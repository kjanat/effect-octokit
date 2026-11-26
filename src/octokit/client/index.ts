import type {
	EndpointInterface,
	EndpointKeys,
	Endpoints,
	OctokitResponse,
	RequestParameters,
	Route,
} from '@octokit/types';
import type { Effect } from 'effect';
import type { Octokit } from 'octokit';
import type { OctokitError } from '../../effect/errors/index.js';
import { operation } from '../../effect/execution/index.js';

export const rawRequest = Symbol('effect-octokit.rawRequest');

export interface Request<D extends object = object> {
	<T = unknown, O extends RequestParameters = RequestParameters>(
		options: O & { method?: string } & ('url' extends keyof D ? { url?: string } : { url: string }),
	): Effect.Effect<OctokitResponse<T>, OctokitError>;
	<R extends Route>(
		route: EndpointKeys | R,
		options?: R extends EndpointKeys ? Endpoints[R]['parameters'] & RequestParameters : RequestParameters,
	): Effect.Effect<
		R extends EndpointKeys ? Endpoints[R]['response'] : OctokitResponse<unknown>,
		OctokitError
	>;
	defaults<O extends RequestParameters = RequestParameters>(defaults: O): Request<D & O>;
	endpoint: EndpointInterface<D>;
	readonly [rawRequest]: Octokit['request'];
}

type RawRequest = Octokit['request'];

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

export function wrapRequest<D extends object = object>(raw: RawRequest): Request<D> {
	const invoke = (route: string | RequestParameters, options?: RequestParameters) => {
		const parameters = typeof route === 'string' ? options : route;
		return operation(
			(signal) =>
				typeof route === 'string'
					? raw(route, requestOptions(parameters, signal, raw.endpoint.DEFAULTS))
					: raw(
							requestOptions(parameters, signal, raw.endpoint.DEFAULTS) as RequestParameters & {
								url: string;
							},
						),
			requestSignal(parameters, raw.endpoint.DEFAULTS),
		);
	};
	return Object.assign(invoke, {
		[rawRequest]: raw,
		endpoint: raw.endpoint,
		defaults: (defaults: RequestParameters) => wrapRequest(raw.defaults(defaults)),
	}) as Request<D>;
}

export function bindRequest(client: Pick<Octokit, 'request'>): Request {
	return wrapRequest(client.request);
}
