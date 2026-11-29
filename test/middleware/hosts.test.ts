import { describe, expect, test } from 'bun:test';
import { OAuthApp } from '@octokit/oauth-app';
import { Effect } from 'effect';
import { createOAuthAWSLambdaAPIGatewayV2Handler } from '../../src/octokit/middleware/lambda.ts';
import { normalizeEvent } from '../../src/octokit/middleware/lambda-event.ts';
import { createOAuthWebWorkerHandler, invoke } from '../../src/octokit/middleware/web.ts';

const app = new OAuthApp({ clientId: 'client', clientSecret: 'secret' });

describe('host middleware', () => {
	test('runs the web handler lazily and preserves redirects and misses', async () => {
		const handler = createOAuthWebWorkerHandler(app, { pathPrefix: '/custom' });
		let calls = 0;
		const operation = invoke((request: Request) => {
			calls++;
			return handler(request);
		}, new Request('https://example.test/custom/login?state=example'));
		expect(calls).toBe(0);
		const response = await Effect.runPromise(operation);
		expect(calls).toBe(1);
		expect(response?.status).toBe(302);
		expect(new URL(response?.headers.get('location') ?? '').searchParams.get('state')).toBe('example');
		expect(await handler(new Request('https://example.test/other/login'))).toBeUndefined();
	});

	test('preserves Lambda v2 results and misses', async () => {
		const handler = createOAuthAWSLambdaAPIGatewayV2Handler(app, { pathPrefix: '/custom' });
		const event = {
			version: '2.0',
			routeKey: '$default',
			rawPath: '/custom/login',
			rawQueryString: 'state=example',
			headers: { host: 'example.test' },
			isBase64Encoded: false,
			requestContext: {
				accountId: 'account',
				apiId: 'api',
				domainName: 'example.test',
				domainPrefix: 'example',
				http: {
					method: 'GET',
					path: '/custom/login',
					protocol: 'HTTP/1.1',
					sourceIp: '127.0.0.1',
					userAgent: 'test',
				},
				requestId: 'request',
				routeKey: '$default',
				stage: '$default',
				time: '',
				timeEpoch: 0,
			},
		} satisfies Parameters<typeof handler>[0];
		const response = await handler(event);
		expect(response?.statusCode).toBe(302);
		expect(new URL(String(response?.headers?.location)).searchParams.get('state')).toBe('example');
		event.rawPath = '/other/login';
		expect(await handler(event)).toBeUndefined();
		const encoded = {
			...event,
			rawPath: '/custom/token',
			isBase64Encoded: true,
			body: btoa(unescape(encodeURIComponent(JSON.stringify({ code: 'éxample' })))),
			headers: { host: 'example.test', 'content-type': 'application/json', Cookie: 'existing=yes' },
			cookies: ['session=example'],
			requestContext: { ...event.requestContext, http: { ...event.requestContext.http, method: 'POST' } },
		};
		const normalized = normalizeEvent(encoded);
		expect(normalized.headers.Cookie).toBe('existing=yes; session=example');
		expect(normalized.isBase64Encoded).toBe(false);
		expect(normalizeEvent(normalized).body).toBe(normalized.body);
		expect(normalizeEvent(normalized).headers.Cookie).toBe('existing=yes; session=example');
		expect(encoded.headers.Cookie).toBe('existing=yes');
		const tokenApp = new OAuthApp({ clientId: 'client', clientSecret: 'secret' });
		let receivedCode = '';
		Object.defineProperty(tokenApp, 'createToken', {
			value: async ({ code }: { code: string }) => {
				receivedCode = code;
				return { authentication: { token: 'test-token', clientSecret: 'secret' } };
			},
		});
		const encodedResponse = await createOAuthAWSLambdaAPIGatewayV2Handler(tokenApp, {
			pathPrefix: '/custom',
		})(encoded);
		expect(encodedResponse?.statusCode).toBe(201);
		expect(receivedCode).toBe('éxample');
		expect(JSON.parse(encodedResponse?.body ?? '').authentication).toEqual({ token: 'test-token' });
		const tokenHandler = createOAuthAWSLambdaAPIGatewayV2Handler(tokenApp, { pathPrefix: '/custom' });
		for (const body of ['{}', '/w==']) {
			const malformed = { ...encoded, body };
			expect((await tokenHandler(malformed))?.statusCode).toBe(400);
			expect(await tokenHandler({ ...malformed, rawPath: '/other/token' })).toBeUndefined();
		}
		const empty = await tokenHandler({ ...encoded, body: '' });
		expect(empty?.statusCode).toBe(400);
		expect(JSON.parse(empty?.body ?? '').error).toContain('"code" parameter is required');
	});
});

describe('Node middleware', () => {
	test('calls next once for a miss and handles a matching route', async () => {
		const { createOAuthNodeMiddleware } = await import('../../src/octokit/middleware/node.ts');
		const handler = createOAuthNodeMiddleware(app, { pathPrefix: '/custom' });
		let nextCalls = 0;
		const response: {
			status: number;
			headers: Record<string, string>;
			writeHead(status: number, headers: Record<string, string>): void;
			end(): void;
		} = {
			status: 0,
			headers: {},
			writeHead(status: number, headers: Record<string, string>) {
				this.status = status;
				this.headers = headers;
			},
			end() {},
		};
		const { Readable } = await import('node:stream');
		const request = (url: string) => Object.assign(Readable.from([]), { method: 'GET', url, headers: {} });
		expect(await handler(request('/other/login'), response, () => nextCalls++)).toBe(false);
		expect(nextCalls).toBe(1);
		expect(await handler(request('/custom/login?state=example'), response, () => nextCalls++)).toBe(true);
		expect(nextCalls).toBe(1);
		expect(response.status).toBe(302);
		expect(new URL(response.headers.location).searchParams.get('state')).toBe('example');
	});

	test('handles a request stream error without falling through', async () => {
		const { createOAuthNodeMiddleware } = await import('../../src/octokit/middleware/node.ts');
		const { PassThrough } = await import('node:stream');
		const handler = createOAuthNodeMiddleware(app, { pathPrefix: '/custom' });
		const request = Object.assign(new PassThrough(), { method: 'POST', url: '/custom/token', headers: {} });
		let status = 0;
		let nextCalls = 0;
		const response = {
			writeHead(value: number) {
				status = value;
			},
			end() {},
		};
		const result = handler(request, response, () => nextCalls++);
		await Promise.resolve();
		request.destroy(new Error('client disconnected'));
		expect(await result).toBe(true);
		expect(status).toBe(400);
		expect(nextCalls).toBe(0);
	});

	test('acknowledges a timed-out webhook once while its handler finishes', async () => {
		const { Webhooks } = await import('@octokit/webhooks');
		const { createWebhooksNodeMiddleware } = await import('../../src/octokit/middleware/node.ts');
		const { Readable } = await import('node:stream');
		const webhooks = new Webhooks({ secret: 'test-secret' });
		let release: (() => void) | undefined;
		let finished: (() => void) | undefined;
		const completed = new Promise<void>((resolve) => {
			finished = resolve;
		});
		webhooks.on('ping', async () => {
			await new Promise<void>((resolve) => {
				release = resolve;
			});
			finished?.();
		});
		const payload = '{ "zen": "hello" }';
		const signature = await webhooks.sign(payload);
		const handler = createWebhooksNodeMiddleware(webhooks, { path: '/custom', timeout: 5 });
		const request = Object.assign(Readable.from([Buffer.from(payload)]), {
			method: 'POST',
			url: '/custom',
			headers: {
				'content-type': 'application/json',
				'x-github-event': 'ping',
				'x-github-delivery': 'delivery',
				'x-hub-signature-256': signature,
			},
		});
		const statuses: number[] = [];
		const response = {
			writeHead(status: number) {
				statuses.push(status);
				return this;
			},
			end() {},
		};
		await handler(request, response);
		expect(statuses).toEqual([202]);
		expect(release).toBeDefined();
		release?.();
		await completed;
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(statuses).toEqual([202]);
	});
});
