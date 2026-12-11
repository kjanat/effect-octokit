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

type HasStringDefaultUrl<D> = [D] extends [never] ? false : [D] extends [{ url: string }] ? true : false;
type UrlRequirement<HasDefaultUrl extends boolean> = [HasDefaultUrl] extends [true]
	? { url?: string }
	: { url: string };
// Octokit drops undefined options, so applying defaults preserves a known URL.
type HasMergedDefaultUrl<HasDefaultUrl extends boolean, Added> = [HasDefaultUrl] extends [true]
	? true
	: HasStringDefaultUrl<Added>;
type MergeDefaultValue<Previous, Added, DropUndefined extends boolean, Key extends PropertyKey> =
	Added extends Record<string, unknown>
		? MergeDefaults<Previous, Added, Key extends 'headers' ? DropUndefined : false>
		: Added extends undefined
			? DropUndefined extends true
				? Previous
				: Added
			: Added;

type LowercaseHeaders<H> = { [K in keyof H as K extends string ? Lowercase<K> : K]: H[K] };
export type NormalizeDefaults<O> = { [K in keyof O]: K extends 'headers' ? LowercaseHeaders<O[K]> : O[K] };
type RequiredKeys<T> = { [K in keyof T]-?: Record<never, never> extends Pick<T, K> ? never : K }[keyof T];
type MergeDefaults<
	D,
	O,
	DropUndefined extends boolean = true,
	Values = MergedValues<D, O, DropUndefined>,
> = Pick<Values, Extract<RequiredKeys<D> | RequiredKeys<O>, keyof Values>> &
	Partial<Omit<Values, RequiredKeys<D> | RequiredKeys<O>>>;
type MergedValues<D, O, DropUndefined extends boolean> = {
	[K in keyof D | keyof O]: K extends keyof O
		? K extends keyof D
			? MergeDefaultValue<D[K], O[K], DropUndefined, K> | (K extends RequiredKeys<O> ? never : D[K])
			: O[K]
		: K extends keyof D
			? D[K]
			: never;
};

export interface Request<D extends object = object, HasDefaultUrl extends boolean = HasStringDefaultUrl<D>> {
	<T = unknown, O extends RequestParameters = RequestParameters>(
		options: O & { method?: string } & UrlRequirement<HasDefaultUrl>,
	): Effect.Effect<OctokitResponse<T>, OctokitError>;
	<R extends Route>(
		route: R,
		options?: R extends EndpointKeys ? Endpoints[R]['parameters'] & RequestParameters : RequestParameters,
	): Effect.Effect<
		R extends EndpointKeys ? Endpoints[R]['response'] : OctokitResponse<unknown>,
		OctokitError
	>;
	defaults<O extends RequestParameters = RequestParameters>(
		defaults: O,
	): Request<MergeDefaults<D, NormalizeDefaults<O>>, HasMergedDefaultUrl<HasDefaultUrl, O>>;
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

// Octokit's defaults return type intersects the inputs, but its runtime replaces defined values.
function requestWithDefaults<D extends object, O extends RequestParameters>(
	raw: RequestInterface<D>,
	defaults: O,
): RequestInterface<MergeDefaults<D, NormalizeDefaults<O>>>;
function requestWithDefaults(raw: RequestInterface, defaults: RequestParameters): RequestInterface {
	return raw.defaults(defaults);
}

export function wrapRequest<
	D extends object = object,
	HasDefaultUrl extends boolean = HasStringDefaultUrl<D>,
>(raw: RequestInterface<D>): Request<D, HasDefaultUrl> {
	function invokeRequest<T = unknown, O extends RequestParameters = RequestParameters>(
		options: O & { method?: string } & UrlRequirement<HasDefaultUrl>,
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
			wrapRequest<MergeDefaults<D, NormalizeDefaults<O>>, HasMergedDefaultUrl<HasDefaultUrl, O>>(
				requestWithDefaults(raw, defaults),
			),
	});
}

export function bindRequest(client: Pick<Octokit, 'request'>): Request {
	return wrapRequest(client.request);
}
