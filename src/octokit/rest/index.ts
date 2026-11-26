import type { RequestParameters } from '@octokit/types';
import type { Effect } from 'effect';
import type { Octokit } from 'octokit';
import type { OctokitError } from '../../effect/errors/index.js';
import { operation } from '../../effect/execution/index.js';
import type { Request } from '../client/index.js';
import { rawRequest, requestOptions, requestSignal, wrapRequest } from '../client/index.js';

type Method<M> = M extends (...args: infer A) => Promise<infer R>
	? ((...args: A) => Effect.Effect<R, OctokitError>) & { readonly [rawRequest]: M } & (M extends {
				endpoint: infer E;
			}
				? { endpoint: E }
				: object) &
			(M extends { defaults: (...args: never[]) => unknown }
				? { defaults<O extends RequestParameters = RequestParameters>(defaults: O): Request<O> }
				: object)
	: never;
export type Rest<R> = { [N in keyof R]: { [M in keyof R[N]]: Method<R[N][M]> } };

export function bindRestNamespace<N extends object>(rawNamespace: N): { [M in keyof N]: Method<N[M]> } {
	const methods = new Map<PropertyKey, unknown>();
	return new Proxy(rawNamespace, {
		get(target, name, receiver) {
			const raw = Reflect.get(target, name, receiver);
			if (typeof raw !== 'function') return raw;
			if (methods.has(name)) return methods.get(name);
			const method = raw as unknown as Octokit['request'];
			const invoke = (parameters?: RequestParameters) =>
				operation(
					(signal) =>
						method(
							requestOptions(parameters, signal, method.endpoint.DEFAULTS) as RequestParameters & {
								url: string;
							},
						),
					requestSignal(parameters, method.endpoint.DEFAULTS),
				);
			const wrapped = Object.assign(invoke, {
				[rawRequest]: method,
				endpoint: method.endpoint,
				defaults: (defaults: RequestParameters) => wrapRequest(method.defaults(defaults)),
			});
			methods.set(name, wrapped);
			return wrapped;
		},
	}) as { [M in keyof N]: Method<N[M]> };
}

export function bindRest<R extends Octokit['rest']>(client: { rest: R }): Rest<R> {
	const namespaces = new Map<PropertyKey, object>();
	return new Proxy(client.rest, {
		get(target, namespace, receiver) {
			const rawNamespace = Reflect.get(target, namespace, receiver);
			if (typeof rawNamespace !== 'object' || rawNamespace === null) return rawNamespace;
			const cached = namespaces.get(namespace);
			if (cached) return cached;
			const adapted = bindRestNamespace(rawNamespace);
			namespaces.set(namespace, adapted);
			return adapted;
		},
	}) as Rest<R>;
}
