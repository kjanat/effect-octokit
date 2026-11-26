import type { Endpoints, RequestParameters } from '@octokit/types';
import type { Effect } from 'effect';
import type { OctokitError } from '../../effect/errors/index.js';
import type { Request } from '../client/index.js';
import type { Rest } from '../rest/index.js';
import { bindRestNamespace } from '../rest/index.js';
import type { EnterpriseCatalog } from './enterprise-catalog.js';
import { enterpriseProfiles } from './enterprise-catalog.js';
import { fingerprint } from './fingerprint.js';

/** Legacy REST namespaces share their identity with the corresponding `rest` namespace. */
export function bindLegacy<R extends object>(client: { rest: R }, rest: Rest<R>): Partial<Rest<R>> {
	const result: Partial<Rest<R>> = {};
	for (const key of Reflect.ownKeys(client.rest)) {
		const alias = Object.getOwnPropertyDescriptor(client, key);
		if (alias && 'value' in alias && alias.value === Reflect.get(client.rest, key)) {
			Reflect.set(result, key, Reflect.get(rest, key));
		}
	}
	return result;
}

type EndpointHelpers = Pick<Request, 'endpoint' | 'defaults'>;
type CanonicalRoute<Route extends string> = Route extends `${infer Prefix}:${infer Parameter}/${infer Rest}`
	? CanonicalRoute<`${Prefix}{${Parameter}}/${Rest}`>
	: Route extends `${infer Prefix}:${infer Parameter}`
		? `${Prefix}{${Parameter}}`
		: Route;
export type EnterpriseMethod<
	Route extends string = string,
	Canonical extends string = CanonicalRoute<Route>,
> = Canonical extends keyof Endpoints
	? Record<never, never> extends Endpoints[Canonical]['parameters']
		? (
				parameters?: Endpoints[Canonical]['parameters'],
			) => Effect.Effect<Endpoints[Canonical]['response'], OctokitError>
		: (
				parameters: Endpoints[Canonical]['parameters'],
			) => Effect.Effect<Endpoints[Canonical]['response'], OctokitError>
	: (parameters?: RequestParameters) => Effect.Effect<unknown, OctokitError>;
export type EnterpriseNamespace = Record<string, EnterpriseMethod>;
type ExplicitNamespace<N> = {
	[M in keyof N]: N[M] extends (...args: infer A) => PromiseLike<infer R>
		? ((...args: A) => Effect.Effect<R, OctokitError>) & EndpointHelpers
		: EnterpriseMethod;
};
export type EnterpriseProfile = keyof EnterpriseCatalog;
export type Enterprise<P extends EnterpriseProfile> = {
	[N in keyof EnterpriseCatalog[P]]: {
		[M in keyof EnterpriseCatalog[P][N]]: EnterpriseMethod<Extract<EnterpriseCatalog[P][N][M], string>> &
			EndpointHelpers;
	};
};

/** Bind only namespaces explicitly identified as belonging to an installed Enterprise plugin. */
export function bindEnterprise<Client extends object, P extends EnterpriseProfile>(
	client: Client,
	profile: P,
): Enterprise<P>;
export function bindEnterprise<Client extends object, Key extends keyof Client>(
	client: Client,
	namespaces: readonly Key[],
): { [K in Key]: ExplicitNamespace<Client[K]> };
export function bindEnterprise(client: object, profile: EnterpriseProfile | readonly PropertyKey[]): object {
	let namespaces: readonly PropertyKey[];
	if (typeof profile === 'string') {
		const entries = Object.entries(enterpriseProfiles[profile]);
		for (const [name, expected] of entries) {
			const namespace: unknown = Reflect.get(client, name);
			if (typeof namespace !== 'object' || namespace === null) {
				throw new TypeError(`Enterprise profile ${profile} is not installed`);
			}
			const actual: Array<[string, string]> = [];
			for (const methodName of Object.keys(namespace).sort()) {
				const method: unknown = Reflect.get(namespace, methodName);
				const endpoint: unknown = typeof method === 'function' ? Reflect.get(method, 'endpoint') : undefined;
				const defaults: unknown =
					typeof endpoint === 'function' ? Reflect.get(endpoint, 'DEFAULTS') : undefined;
				if (typeof defaults !== 'object' || defaults === null) {
					throw new TypeError(`Enterprise profile ${profile} is not installed`);
				}
				actual.push([methodName, `${Reflect.get(defaults, 'method')} ${Reflect.get(defaults, 'url')}`]);
			}
			if (fingerprint(actual) !== expected) {
				throw new TypeError(`Enterprise profile ${profile} is not installed`);
			}
		}
		namespaces = entries.map(([name]) => name);
	} else {
		namespaces = profile;
	}
	const result = {};
	for (const key of namespaces) {
		const namespace: unknown = Reflect.get(client, key);
		if (typeof namespace !== 'object' || namespace === null) {
			throw new TypeError(`Enterprise namespace ${String(key)} is not installed`);
		}
		Reflect.set(result, key, bindRestNamespace(namespace));
	}
	return result;
}
