import type { PaginatingEndpoints } from '@octokit/plugin-paginate-rest';
import type {
	EndpointOptions,
	GetResponseTypeFromEndpointMethod,
	OctokitResponse,
	Route as OctokitRoute,
	RequestInterface,
	RequestParameters,
} from '@octokit/types';
import { Effect, Predicate, Stream } from 'effect';
import type { Octokit } from 'octokit';
import type { OctokitError } from '../../effect/errors/index.ts';
import { paginationFailure } from '../../effect/errors/index.ts';
import { operation } from '../../effect/execution/index.ts';
import { fromIterator } from '../../effect/streams/index.ts';
import { rawRequest, requestOptions } from '../client/index.ts';

export type Client = Pick<Octokit, 'request' | 'paginate'>;
export type Options = Record<string, unknown> & {
	request?: Record<string, unknown> & { signal?: AbortSignal };
};
type Method = {
	(...args: never[]): Promise<unknown>;
	endpoint: { (route?: unknown, parameters?: Options): Options; DEFAULTS?: Options };
	defaults: (options: Options) => Method;
};
export type Route = string | Options | Method | { [rawRequest]: Method };
export type Page = { data: unknown[]; [key: string]: unknown };
export type Mapper = (page: Page, done: () => void) => unknown[];

function signals(...values: Array<AbortSignal | undefined>): AbortSignal | undefined {
	const present = values.filter((value): value is AbortSignal => value !== undefined);
	return present.length > 1 ? AbortSignal.any(present) : present[0];
}

function restSignal(client: Client, route: Route, parameters?: Options): AbortSignal | undefined {
	const method =
		typeof route === 'function' && rawRequest in route
			? (route as unknown as { [rawRequest]: Method })[rawRequest]
			: typeof route === 'function'
				? route
				: (client.request as unknown as Method);
	const defaults = method.endpoint.DEFAULTS;
	return signals(
		defaults?.request?.signal,
		parameters?.request?.signal,
		typeof route === 'object' && 'request' in route ? route.request?.signal : undefined,
	);
}

function prepare(
	client: Client,
	route: Route,
	parameters: Options | undefined,
	signal: AbortSignal,
): [Method, Options] {
	if (typeof route === 'function' && rawRequest in route) {
		route = (route as unknown as { [rawRequest]: Method })[rawRequest];
	}
	const method = typeof route === 'function' ? route : (client.request as unknown as Method);
	const options = (
		typeof route === 'function' ? method.endpoint(parameters) : method.endpoint(route, parameters)
	) as Options;
	const originalSignal = options.request?.signal;
	const combined = originalSignal ? AbortSignal.any([signal, originalSignal]) : signal;
	const guarded = requestOptions(options as RequestParameters, combined);
	return [method.defaults({ request: guarded.request }), { ...options, request: guarded.request }];
}

type Data<T> = T extends { data: infer D } ? D : never;
type Metadata = 'repository_selection' | 'total_count' | 'total_commits' | 'incomplete_results';
type ArrayKeys<T> = { [K in keyof T]-?: T[K] extends unknown[] ? K : never }[keyof T];
type Normalized<T> = T extends { data: infer D }
	? Omit<T, 'data'> & {
			data: D extends unknown[]
				? D
				: D extends object
					? D[ArrayKeys<D>] & Pick<D, Extract<keyof D, Metadata>>
					: never;
		}
	: never;
type Raw<M> = M extends { readonly [rawRequest]: infer R } ? R : M;
type MethodResponse<M> =
	Raw<M> extends RequestInterface ? Normalized<GetResponseTypeFromEndpointMethod<Raw<M>>> : never;
type MethodParams<M> = Raw<M> extends (...args: infer P) => unknown ? P[0] : never;
export type MethodInput = RequestInterface | { readonly [rawRequest]: RequestInterface };
type MapperOf<P, M extends unknown[]> = (page: P, done: () => void) => M;
type Item<D> = D extends readonly (infer I)[] ? I : never;

export type { Data, MapperOf, MethodParams, MethodResponse };
export interface PageStreams {
	<R extends keyof PaginatingEndpoints>(
		route: R,
		parameters?: PaginatingEndpoints[R]['parameters'],
	): Stream.Stream<OctokitResponse<Data<PaginatingEndpoints[R]['response']>>, OctokitError>;
	<T>(options: EndpointOptions): Stream.Stream<OctokitResponse<T[]>, OctokitError>;
	<M extends MethodInput>(
		method: M,
		parameters?: MethodParams<M>,
	): Stream.Stream<MethodResponse<M>, OctokitError>;
	<T, R extends OctokitRoute = OctokitRoute>(
		route: R,
		parameters?: R extends keyof PaginatingEndpoints
			? PaginatingEndpoints[R]['parameters']
			: RequestParameters,
	): Stream.Stream<OctokitResponse<T[]>, OctokitError>;
}
export interface ItemStreams {
	<R extends keyof PaginatingEndpoints>(
		route: R,
		parameters?: PaginatingEndpoints[R]['parameters'],
	): Stream.Stream<Item<Data<PaginatingEndpoints[R]['response']>>, OctokitError>;
	<T>(options: EndpointOptions): Stream.Stream<T, OctokitError>;
	<M extends MethodInput>(
		method: M,
		parameters?: MethodParams<M>,
	): Stream.Stream<Item<Data<MethodResponse<M>>>, OctokitError>;
	<T, R extends OctokitRoute = OctokitRoute>(
		route: R,
		parameters?: R extends keyof PaginatingEndpoints
			? PaginatingEndpoints[R]['parameters']
			: RequestParameters,
	): Stream.Stream<T, OctokitError>;
}
export interface Paginate {
	<R extends keyof PaginatingEndpoints, M extends unknown[]>(
		route: R,
		mapper: MapperOf<PaginatingEndpoints[R]['response'], M>,
	): Effect.Effect<M, OctokitError>;
	<R extends keyof PaginatingEndpoints, M extends unknown[]>(
		route: R,
		parameters: PaginatingEndpoints[R]['parameters'],
		mapper: MapperOf<PaginatingEndpoints[R]['response'], M>,
	): Effect.Effect<M, OctokitError>;
	<R extends keyof PaginatingEndpoints>(
		route: R,
		parameters?: PaginatingEndpoints[R]['parameters'],
	): Effect.Effect<Data<PaginatingEndpoints[R]['response']>, OctokitError>;
	<T, M>(
		options: EndpointOptions,
		mapper: MapperOf<OctokitResponse<T[]>, M[]>,
	): Effect.Effect<M[], OctokitError>;
	<T>(options: EndpointOptions): Effect.Effect<T[], OctokitError>;
	<M extends MethodInput, A extends unknown[]>(
		method: M,
		mapper: MapperOf<MethodResponse<M>, A>,
	): Effect.Effect<A, OctokitError>;
	<M extends MethodInput, A extends unknown[]>(
		method: M,
		parameters: MethodParams<M>,
		mapper: MapperOf<MethodResponse<M>, A>,
	): Effect.Effect<A, OctokitError>;
	<M extends MethodInput>(
		method: M,
		parameters?: MethodParams<M>,
	): Effect.Effect<Data<MethodResponse<M>>, OctokitError>;
	<T, R extends OctokitRoute = OctokitRoute>(
		route: R,
		parameters?: R extends keyof PaginatingEndpoints
			? PaginatingEndpoints[R]['parameters']
			: RequestParameters,
	): Effect.Effect<T[], OctokitError>;
	iterator: PageStreams;
}

export function bindPagination(client: Client) {
	const pages = (route: Route, parameters?: Options) =>
		fromIterator<Page>(
			(signal) => {
				const [method, options] = prepare(client, route, parameters, signal);
				return client.paginate.iterator(method as never, options as never) as AsyncIterable<Page>;
			},
			restSignal(client, route, parameters),
		);
	const items = (route: Route, parameters?: Options) =>
		pages(route, parameters).pipe(Stream.flatMap((page) => Stream.fromIterable(page.data)));
	const paginate = (route: Route, parametersOrMapper?: Options | Mapper, mapper?: Mapper) => {
		const parameters = typeof parametersOrMapper === 'function' ? undefined : parametersOrMapper;
		const map = typeof parametersOrMapper === 'function' ? parametersOrMapper : mapper;
		return operation(
			(signal) => {
				const [method, options] = prepare(client, route, parameters, signal);
				return client.paginate(method as never, options as never, map as never) as Promise<unknown[]>;
			},
			restSignal(client, route, parameters),
		);
	};
	return {
		paginate: Object.assign(paginate, { iterator: pages }) as unknown as Paginate,
		pages: pages as PageStreams,
		items: items as ItemStreams,
	};
}

type GraphqlPaginator = Octokit['graphql']['paginate'];
const graphqlPaginationError = (error: OctokitError): OctokitError => {
	if (
		error._tag === 'UnknownError' &&
		Predicate.isObject(error.originalCause) &&
		(error.originalCause.name === 'MissingPageInfo' ||
			error.originalCause.name === 'MissingCursorChangeError')
	) {
		return paginationFailure(error.originalCause, 'graphql.paginate');
	}
	return error;
};
export function bindGraphqlPagination(client: {
	graphql: { paginate: GraphqlPaginator; endpoint?: { DEFAULTS?: RequestParameters } };
}) {
	const iterator = <T = unknown>(query: string, parameters?: RequestParameters) =>
		fromIterator<T>(
			(signal) =>
				client.graphql.paginate.iterator(
					query,
					requestOptions(parameters, signal, client.graphql.endpoint?.DEFAULTS),
				),
			signals(client.graphql.endpoint?.DEFAULTS?.request?.signal, parameters?.request?.signal),
		).pipe(Stream.mapError(graphqlPaginationError));
	const paginate = <T extends object = object>(query: string, parameters?: RequestParameters) =>
		operation<T>(
			(signal) =>
				client.graphql.paginate<T>(
					query,
					requestOptions(parameters, signal, client.graphql.endpoint?.DEFAULTS),
				),
			signals(client.graphql.endpoint?.DEFAULTS?.request?.signal, parameters?.request?.signal),
		).pipe(Effect.mapError(graphqlPaginationError));
	return Object.assign(paginate, { iterator });
}
