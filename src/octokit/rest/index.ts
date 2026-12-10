import type { EndpointInterface, RequestInterface, RequestParameters } from '@octokit/types';
import type { Effect } from 'effect';
import { Predicate } from 'effect';
import type { OctokitError } from '../../effect/errors/index.js';
import { operation } from '../../effect/execution/index.js';
import type { Request } from '../client/index.js';
import {
	isRequestInterface,
	rawRequest,
	requestOptions,
	requestSignal,
	requestUrlOf,
	wrapRequest,
} from '../client/index.js';

// biome-ignore lint/complexity/noBannedTypes: The Enterprise SDK declares these endpoints as Function.
type UntypedFunction = Function;

// Octokit ignores an explicit undefined URL and keeps the endpoint URL.
type RestDefaults<O> = O extends { url: infer U extends string | undefined }
	? undefined extends U
		? Omit<O, 'url'> & { url: string }
		: O
	: O;

type Method<M> = M extends (...args: infer A) => infer R
	? ((...args: A) => Effect.Effect<Awaited<R>, OctokitError>) &
			(M extends {
				endpoint: infer E extends EndpointInterface<{ url: string }>;
				defaults: RequestInterface['defaults'];
			}
				? {
						readonly [rawRequest]: M;
						endpoint: E;
						defaults<O extends RequestParameters = RequestParameters>(defaults: O): Request<RestDefaults<O>>;
					}
				: object)
	: M extends UntypedFunction
		? (...args: unknown[]) => Effect.Effect<unknown, OctokitError>
		: M;
export type RestNamespace<N> = { [M in keyof N]: Method<N[M]> };
export type Rest<R> = {
	[N in keyof R]: R[N] extends (...args: never[]) => unknown ? R[N] : RestNamespace<R[N]>;
};

type RestEndpointMethod = RequestInterface<{ url: string }>;

function isRestEndpointMethod(value: unknown): value is RestEndpointMethod {
	return isRequestInterface(value) && Predicate.isString(value.endpoint.DEFAULTS.url);
}

function wrapRestEndpointMethod(method: RestEndpointMethod) {
	const invokeRestEndpoint = (parameters?: RequestParameters) =>
		operation(
			(signal) =>
				method({
					...requestOptions(parameters, signal, method.endpoint.DEFAULTS),
					url: requestUrlOf(parameters, method.endpoint.DEFAULTS),
				}),
			requestSignal(parameters, method.endpoint.DEFAULTS),
		);
	return Object.assign(invokeRestEndpoint, {
		[rawRequest]: method,
		endpoint: method.endpoint,
		defaults: (defaults: RequestParameters) => wrapRequest(method.defaults(defaults)),
	});
}

export function bindRestNamespace<N extends object>(rawNamespace: N): RestNamespace<N>;
export function bindRestNamespace(rawNamespace: object): object {
	const wrappedMethodsByName = new Map<PropertyKey, unknown>();
	return new Proxy(rawNamespace, {
		get(target, name, receiver) {
			const rawMember: unknown = Reflect.get(target, name, receiver);
			if (!Predicate.isFunction(rawMember)) return rawMember;
			const cachedMethod = wrappedMethodsByName.get(name);
			if (cachedMethod) return cachedMethod;
			const wrappedMethod = isRestEndpointMethod(rawMember)
				? wrapRestEndpointMethod(rawMember)
				: (...args: unknown[]) => operation(async () => Reflect.apply(rawMember, target, args));
			wrappedMethodsByName.set(name, wrappedMethod);
			return wrappedMethod;
		},
	});
}

export function bindRest<R extends object>(client: { rest: R }): Rest<R>;
export function bindRest(client: { rest: object }): object {
	const wrappedNamespacesByName = new Map<PropertyKey, object>();
	return new Proxy(client.rest, {
		get(target, namespaceName, receiver) {
			const rawNamespace: unknown = Reflect.get(target, namespaceName, receiver);
			if (!Predicate.isObjectOrArray(rawNamespace)) return rawNamespace;
			const cachedNamespace = wrappedNamespacesByName.get(namespaceName);
			if (cachedNamespace) return cachedNamespace;
			const wrappedNamespace = bindRestNamespace(rawNamespace);
			wrappedNamespacesByName.set(namespaceName, wrappedNamespace);
			return wrappedNamespace;
		},
	});
}
