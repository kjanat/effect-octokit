import { Predicate, Schema } from 'effect';
import { HttpBody, HttpClientRequest, HttpMethod } from 'effect/http';
import { directBodyRoutes, jsonBodyMethods, queryParametersByRoute } from '../generated/transport.ts';
import type { GitHubOptions } from './model.ts';
import { GitHubError } from './model.ts';

const decodeHeaders = Schema.decodeUnknownSync(Schema.Record(Schema.String, Schema.String));
const uploadRoute = 'POST /repos/{owner}/{repo}/releases/{release_id}/assets';

export function removeTrailingSlashes(input: string) {
	let end = input.length;
	while (end > 0 && input[end - 1] === '/') end--;
	return input.slice(0, end);
}

export function normalizeBaseUrl(input: string) {
	const url = new URL(input);
	if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
		throw new GitHubError({
			message: 'Expected an HTTP API base URL without credentials, query or fragment',
		});
	}
	return removeTrailingSlashes(url.href);
}

function assertTrustedUrl(url: URL, baseUrl: string) {
	const base = new URL(baseUrl);
	const prefix = removeTrailingSlashes(base.pathname);
	const apiPath = !prefix || url.pathname === prefix || url.pathname.startsWith(`${prefix}/`);
	const enterprisePath =
		prefix.endsWith('/api/v3') &&
		(url.pathname === `${prefix.slice(0, -3)}/graphql` ||
			url.pathname.startsWith(`${prefix.slice(0, -3)}/uploads/`) ||
			url.pathname.startsWith(`${prefix.slice(0, -7)}/manage/v1/`));
	const upload = baseUrl === 'https://api.github.com' && url.origin === 'https://uploads.github.com';
	if (
		url.username ||
		url.password ||
		url.hash ||
		!(upload || (url.origin === base.origin && (apiPath || enterprisePath)))
	) {
		throw new GitHubError({ message: 'Refused a URL outside the configured GitHub API' });
	}
}

function pathComponent(value: unknown) {
	if (typeof value !== 'string' && typeof value !== 'number')
		throw new TypeError('Expected a path parameter');
	if (value === '.' || value === '..' || value === '') throw new TypeError('Invalid path segment');
	return encodeURIComponent(value);
}

function appendQuery(url: URL, name: string, value: unknown) {
	if (value === undefined) return;
	if (Array.isArray(value)) {
		for (const item of value) appendQuery(url, `${name}[]`, item);
	} else {
		if (
			typeof value !== 'string' &&
			typeof value !== 'number' &&
			typeof value !== 'boolean' &&
			value !== null
		)
			throw new TypeError('Invalid query value');
		url.searchParams.append(name, String(value));
	}
}

function httpBody(value: unknown, contentType?: string) {
	if (value === undefined) return undefined;
	if (HttpBody.isHttpBody(value)) return value;
	if (value instanceof Uint8Array) return HttpBody.uint8Array(value, contentType);
	if (value instanceof ArrayBuffer) return HttpBody.uint8Array(new Uint8Array(value), contentType);
	if (value instanceof Blob)
		return HttpBody.raw(value, {
			contentType: contentType ?? (value.type || 'application/octet-stream'),
			contentLength: value.size,
		});
	if (value instanceof ReadableStream) return HttpBody.raw(value, { contentType });
	if (typeof value === 'string') return HttpBody.text(value, contentType);
	return HttpBody.jsonUnsafe(value, contentType);
}

export function prepare(
	baseUrl: string,
	options: GitHubOptions,
	route: string,
	parameters: Record<string, unknown>,
) {
	const separator = route.indexOf(' ');
	const method = route.slice(0, separator);
	if (!HttpMethod.isHttpMethod(method) || separator < 0) throw new TypeError('Expected METHOD and path');
	const { headers, ...fields } = parameters;
	const path = route
		.slice(separator + 1)
		.replace(/\{(\+?)([\w-]+)\}/g, (_, reserved: string, key: string) => {
			const value = fields[key];
			delete fields[key];
			if (
				(reserved || key === 'path' || (key === 'ref' && route.includes('/git/'))) &&
				typeof value === 'string'
			)
				return value.split('/').map(pathComponent).join('/');
			return pathComponent(value);
		});
	const uploads = route === uploadRoute;
	const root = uploads
		? baseUrl === 'https://api.github.com'
			? 'https://uploads.github.com'
			: baseUrl.replace(/\/api\/v3$/, '/api/uploads')
		: path.startsWith('/manage/v1/')
			? baseUrl.replace(/\/api\/v3$/, '')
			: path === '/graphql'
				? baseUrl.replace(/\/api\/v3$/, '/api')
				: baseUrl;
	const url = new URL(path.startsWith('/') ? root + path : path);
	assertTrustedUrl(url, baseUrl);
	const read = method === 'GET' || method === 'HEAD';
	if (Predicate.isObject(fields.query) && !Array.isArray(fields.query)) {
		for (const [key, value] of Object.entries(fields.query)) appendQuery(url, key, value);
		delete fields.query;
	}
	for (const key of read ? Object.keys(fields) : (queryParametersByRoute[route] ?? [])) {
		appendQuery(url, key, fields[key]);
		delete fields[key];
	}
	const data = directBodyRoutes.includes(route)
		? fields.body
		: Object.keys(fields).length === 1 && 'data' in fields
			? fields.data
			: Object.keys(fields).length > 0
				? fields
				: undefined;
	const request = HttpClientRequest.make(method)(url.href, {
		headers: {
			accept: 'application/vnd.github+json',
			'user-agent': options.userAgent ?? 'effect-github',
			'x-github-api-version': options.apiVersion ?? '2026-03-10',
			...options.headers,
			...(headers === undefined ? {} : decodeHeaders(headers)),
		},
	});
	const contentType = request.headers['content-type'];
	const body =
		jsonBodyMethods[route.slice(separator + 1)]?.includes(method) && fields.body !== undefined
			? HttpBody.jsonUnsafe(fields.body, contentType)
			: httpBody(data, contentType);
	return body ? HttpClientRequest.setBody(request, body) : request;
}
