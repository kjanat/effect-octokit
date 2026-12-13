import type { EndpointInterface, RequestInterface, RequestParameters } from '@octokit/types';
import type { Effect } from 'effect';
import { Predicate } from 'effect';
import type { OctokitError } from '../../effect/errors/index.js';
import { operation } from '../../effect/execution/index.js';
import type { NormalizeDefaults, Request } from '../client/index.js';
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
						defaults<O extends RequestParameters = RequestParameters>(
							defaults: O,
						): Request<NormalizeDefaults<RestDefaults<O>>>;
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

export function isRestEndpointMethod(value: unknown): value is RestEndpointMethod {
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

function liveRestView(source: object, wrap: (value: unknown) => unknown): object {
	// The proxy target must allow wrapped values even when the SDK object is frozen.
	return new Proxy(
		{},
		{
			get: (_, name) => wrap(Reflect.get(source, name)),
			has: (_, name) => Reflect.has(source, name),
			ownKeys: () => Reflect.ownKeys(source),
			getOwnPropertyDescriptor: (_, name) => {
				const descriptor = Reflect.getOwnPropertyDescriptor(source, name);
				if (!descriptor) return undefined;
				if ('value' in descriptor)
					return { ...descriptor, configurable: true, value: wrap(descriptor.value) };
				return {
					...descriptor,
					configurable: true,
					get: descriptor.get && (() => wrap(Reflect.get(source, name))),
					set: descriptor.set?.bind(source),
				};
			},
			getPrototypeOf: () => Reflect.getPrototypeOf(source),
			set: (_, name, value) => Reflect.set(source, name, value),
			deleteProperty: (_, name) => Reflect.deleteProperty(source, name),
			defineProperty: () => false,
			preventExtensions: () => false,
			setPrototypeOf: () => false,
		},
	);
}

export function bindRestNamespace<N extends object>(rawNamespace: N): RestNamespace<N>;
export function bindRestNamespace(rawNamespace: object): object {
	const wrappedMethods = new WeakMap<object, object>();
	return liveRestView(rawNamespace, (method) => {
		if (!Predicate.isFunction(method)) return method;
		const cached = wrappedMethods.get(method);
		if (cached) return cached;
		const wrapped = isRestEndpointMethod(method)
			? wrapRestEndpointMethod(method)
			: (...args: unknown[]) => operation(async () => Reflect.apply(method, rawNamespace, args));
		wrappedMethods.set(method, wrapped);
		return wrapped;
	});
}

export function bindRest<R extends object>(client: { rest: R }): Rest<R>;
export function bindRest(client: { rest: object }): object {
	const wrappedNamespaces = new WeakMap<object, object>();
	return liveRestView(client.rest, (namespace) => {
		if (!Predicate.isObjectOrArray(namespace)) return namespace;
		const cached = wrappedNamespaces.get(namespace);
		if (cached) return cached;
		const wrapped = bindRestNamespace(namespace);
		wrappedNamespaces.set(namespace, wrapped);
		return wrapped;
	});
}
/** Legacy REST namespaces share their identity with the corresponding `rest` namespace. */
export function bindLegacy(
	facade: object,
	client: object,
	rawRest: object,
	rest: object,
	reservedKeys: ReadonlySet<PropertyKey>,
): void {
	for (const key of Reflect.ownKeys(rawRest)) {
		if (reservedKeys.has(key)) continue;
		const alias = Object.getOwnPropertyDescriptor(client, key);
		if (alias && 'value' in alias && alias.value === Reflect.get(rawRest, key)) {
			Object.defineProperty(facade, key, {
				configurable: true,
				enumerable: true,
				get: () => Reflect.get(rest, key),
			});
		}
	}
}
