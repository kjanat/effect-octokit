import type {
	EndpointInterface,
	EndpointKeys,
	Endpoints,
	OctokitResponse,
	RequestInterface,
	RequestParameters,
	Route,
} from '@octokit/types';
import type { Effect } from 'effect';
import { Predicate } from 'effect';
import type { Octokit } from 'octokit';
import type { OctokitError } from '../../effect/errors/index.js';
import { operation } from '../../effect/execution/index.js';

export const rawRequest = Symbol('effect-octokit.rawRequest');

type UrlRequirementOfDefaults<D extends object> = 'url' extends keyof D ? { url?: string } : { url: string };

export interface Request<D extends object = object> {
	<T = unknown, O extends RequestParameters = RequestParameters>(
		options: O & { method?: string } & UrlRequirementOfDefaults<D>,
	): Effect.Effect<OctokitResponse<T>, OctokitError>;
	<R extends Route>(
		route: R,
		options?: R extends EndpointKeys ? Endpoints[R]['parameters'] & RequestParameters : RequestParameters,
	): Effect.Effect<
		R extends EndpointKeys ? Endpoints[R]['response'] : OctokitResponse<unknown>,
		OctokitError
	>;
	defaults<O extends RequestParameters = RequestParameters>(defaults: O): Request<D & O>;
	endpoint: EndpointInterface<D>;
	readonly [rawRequest]: RequestInterface<D>;
}

export function requestOptions(
	options: RequestParameters | undefined,
	signal: AbortSignal,
	defaults?: RequestParameters,
): RequestParameters {
	const fetch = options?.request?.fetch ?? defaults?.request?.fetch ?? globalThis.fetch;
	return {
		...options,
		request: {
			...options?.request,
			signal,
			fetch: (...args: Parameters<typeof globalThis.fetch>) => {
				signal.throwIfAborted();
				return fetch(...args);
			},
		},
	};
}

export function requestSignal(
	options: RequestParameters | undefined,
	defaults?: RequestParameters,
): AbortSignal | undefined {
	const signals = [options?.request?.signal, defaults?.request?.signal].filter(
		(signal): signal is AbortSignal => signal !== undefined,
	);
	return signals.length > 1 ? AbortSignal.any(signals) : signals[0];
}

export function isRequestInterface(value: unknown): value is RequestInterface {
	return (
		Predicate.isFunction(value) &&
		Predicate.hasProperty(value, 'defaults') &&
		Predicate.isFunction(value.defaults) &&
		Predicate.hasProperty(value, 'endpoint') &&
		Predicate.isFunction(value.endpoint) &&
		Predicate.hasProperty(value.endpoint, 'defaults') &&
		Predicate.isFunction(value.endpoint.defaults) &&
		Predicate.hasProperty(value.endpoint, 'merge') &&
		Predicate.isFunction(value.endpoint.merge) &&
		Predicate.hasProperty(value.endpoint, 'parse') &&
		Predicate.isFunction(value.endpoint.parse) &&
		Predicate.hasProperty(value.endpoint, 'DEFAULTS') &&
		Predicate.isObject(value.endpoint.DEFAULTS)
	);
}

export function requestUrlOf(
	options: RequestParameters | undefined,
	defaults: { readonly url?: string },
): string {
	const url = options?.url ?? defaults.url;
	if (!Predicate.isString(url)) throw new TypeError('The request options and defaults have no url');
	return url;
}

export function wrapRequest<D extends object = object>(raw: RequestInterface<D>): Request<D> {
	function invokeRequest<T = unknown, O extends RequestParameters = RequestParameters>(
		options: O & { method?: string } & UrlRequirementOfDefaults<D>,
	): Effect.Effect<OctokitResponse<T>, OctokitError>;
	function invokeRequest<R extends Route>(
		route: R,
		options?: R extends EndpointKeys ? Endpoints[R]['parameters'] & RequestParameters : RequestParameters,
	): Effect.Effect<
		R extends EndpointKeys ? Endpoints[R]['response'] : OctokitResponse<unknown>,
		OctokitError
	>;
	function invokeRequest(
		routeOrOptions: string | RequestParameters,
		routeParameters?: RequestParameters,
	): Effect.Effect<OctokitResponse<unknown>, OctokitError> {
		const parameters = Predicate.isString(routeOrOptions) ? routeParameters : routeOrOptions;
		return operation(
			(signal) =>
				Predicate.isString(routeOrOptions)
					? raw(routeOrOptions, requestOptions(parameters, signal, raw.endpoint.DEFAULTS))
					: raw<unknown>({
							...requestOptions(parameters, signal, raw.endpoint.DEFAULTS),
							url: requestUrlOf(parameters, raw.endpoint.DEFAULTS),
						}),
			requestSignal(parameters, raw.endpoint.DEFAULTS),
		);
	}
	return Object.assign(invokeRequest, {
		[rawRequest]: raw,
		endpoint: raw.endpoint,
		defaults: <O extends RequestParameters = RequestParameters>(defaults: O) =>
			wrapRequest(raw.defaults(defaults)),
	});
}

export function bindRequest(client: Pick<Octokit, 'request'>): Request {
	return wrapRequest(client.request);
}
