import type { RequestParameters } from '@octokit/types';
import type { Effect } from 'effect';
import type { Octokit } from 'octokit';
import type { OctokitError } from '../../effect/errors/index.js';
import { operation } from '../../effect/execution/index.js';
import { requestOptions, requestSignal } from '../client/index.js';
import { bindGraphqlPagination } from '../pagination/index.js';

export interface Graphql {
	<T>(options: RequestParameters): Effect.Effect<T, OctokitError>;
	<T>(query: string, parameters?: RequestParameters): Effect.Effect<T, OctokitError>;
	defaults(defaults: RequestParameters): Graphql;
	endpoint: Octokit['graphql']['endpoint'];
}

type RawGraphql = ReturnType<Octokit['graphql']['defaults']>;
export function wrapGraphql(raw: RawGraphql): Graphql {
	const invoke = (query: string | RequestParameters, options?: RequestParameters) => {
		const parameters = typeof query === 'string' ? options : query;
		return operation(
			(signal) =>
				typeof query === 'string'
					? raw(query, requestOptions(parameters, signal, raw.endpoint.DEFAULTS))
					: raw(requestOptions(parameters, signal, raw.endpoint.DEFAULTS)),
			requestSignal(parameters, raw.endpoint.DEFAULTS),
		);
	};
	return Object.assign(invoke, {
		endpoint: raw.endpoint,
		defaults: (defaults: RequestParameters) => wrapGraphql(raw.defaults(defaults)),
	}) as Graphql;
}
export function bindGraphql<C extends { graphql: RawGraphql }>(
	client: C,
): Graphql &
	(C['graphql'] extends { paginate: Parameters<typeof bindGraphqlPagination>[0]['graphql']['paginate'] }
		? { paginate: ReturnType<typeof bindGraphqlPagination> }
		: object) {
	const wrapped = wrapGraphql(client.graphql);
	if ('paginate' in client.graphql && typeof client.graphql.paginate === 'function') {
		Object.assign(wrapped, {
			paginate: bindGraphqlPagination(client as unknown as Parameters<typeof bindGraphqlPagination>[0]),
		});
	}
	return wrapped as Graphql &
		(C['graphql'] extends { paginate: Parameters<typeof bindGraphqlPagination>[0]['graphql']['paginate'] }
			? { paginate: ReturnType<typeof bindGraphqlPagination> }
			: object);
}
