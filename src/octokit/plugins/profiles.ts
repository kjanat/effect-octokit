import type { RequestParameters } from '@octokit/types';
import type { Effect } from 'effect';
import type { OctokitError } from '../../effect/errors/index.js';
import { bindRestNamespace, type Rest } from '../rest/index.js';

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

export type EnterpriseMethod = (parameters?: RequestParameters) => Effect.Effect<unknown, OctokitError>;
export type EnterpriseNamespace = Record<string, EnterpriseMethod>;

/** Bind only namespaces explicitly identified as belonging to an installed Enterprise plugin. */
export function bindEnterprise<Client extends object, Key extends keyof Client>(
	client: Client,
	namespaces: readonly Key[],
): { [K in Key]: EnterpriseNamespace } {
	const result = {} as { [K in Key]: EnterpriseNamespace };
	for (const key of namespaces) {
		const namespace = client[key];
		if (typeof namespace !== 'object' || namespace === null) {
			throw new TypeError(`Enterprise namespace ${String(key)} is not installed`);
		}
		Reflect.set(result, key, bindRestNamespace(namespace));
	}
	return result;
}
