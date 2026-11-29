import type { RequestParameters } from '@octokit/types';
import type { Effect } from 'effect';
import { Predicate } from 'effect';
import type { Octokit } from 'octokit';
import type { OctokitError } from '../../effect/errors/index.js';
import { operation } from '../../effect/execution/index.js';
import { requestOptions, requestSignal } from '../client/index.js';
import type { GraphqlPaginator } from '../pagination/index.js';
import { bindGraphqlPagination } from '../pagination/index.js';

export interface Graphql {
	<T>(options: RequestParameters): Effect.Effect<T, OctokitError>;
	<T>(query: string, parameters?: RequestParameters): Effect.Effect<T, OctokitError>;
	defaults(defaults: RequestParameters): Graphql;
	endpoint: Octokit['graphql']['endpoint'];
}

type RawGraphql = ReturnType<Octokit['graphql']['defaults']>;
export type GraphqlPagination = ReturnType<typeof bindGraphqlPagination>;
export type GraphqlOfClient<C extends { graphql: RawGraphql }> = Graphql &
	(C['graphql'] extends { paginate: GraphqlPaginator } ? { paginate: GraphqlPagination } : object);

export function wrapGraphql(raw: RawGraphql): Graphql {
	const invokeGraphql = <T>(
		queryOrOptions: string | RequestParameters,
		queryParameters?: RequestParameters,
	) => {
		const parameters = Predicate.isString(queryOrOptions) ? queryParameters : queryOrOptions;
		return operation(
			(signal) =>
				Predicate.isString(queryOrOptions)
					? raw<T>(queryOrOptions, requestOptions(parameters, signal, raw.endpoint.DEFAULTS))
					: raw<T>(requestOptions(parameters, signal, raw.endpoint.DEFAULTS)),
			requestSignal(parameters, raw.endpoint.DEFAULTS),
		);
	};
	return Object.assign(invokeGraphql, {
		endpoint: raw.endpoint,
		defaults: (defaults: RequestParameters) => wrapGraphql(raw.defaults(defaults)),
	});
}

function isGraphqlPaginator(value: unknown): value is GraphqlPaginator {
	return (
		Predicate.isFunction(value) &&
		Predicate.hasProperty(value, 'iterator') &&
		Predicate.isFunction(value.iterator)
	);
}

export function bindGraphql<C extends { graphql: RawGraphql }>(client: C): GraphqlOfClient<C>;
export function bindGraphql(client: {
	graphql: RawGraphql;
}): Graphql | (Graphql & { paginate: GraphqlPagination }) {
	const wrappedGraphql = wrapGraphql(client.graphql);
	const graphqlPaginator: unknown = Reflect.get(client.graphql, 'paginate');
	if (!isGraphqlPaginator(graphqlPaginator)) return wrappedGraphql;
	return Object.assign(wrappedGraphql, {
		paginate: bindGraphqlPagination({
			graphql: { paginate: graphqlPaginator, endpoint: client.graphql.endpoint },
		}),
	});
}
