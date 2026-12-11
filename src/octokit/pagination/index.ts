import type { PaginatingEndpoints } from '@octokit/plugin-paginate-rest';
import type {
	EndpointOptions,
	Endpoints,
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
import { rawRequest, requestOptions, requestUrlOf } from '../client/index.ts';

export type Client = Pick<Octokit, 'request' | 'paginate'>;
export type Options = RequestParameters;
export type Route = string | Options | RequestInterface | { readonly [rawRequest]: RequestInterface };
type Metadata = 'repository_selection' | 'total_count' | 'total_commits' | 'incomplete_results';
type EmptyPage = {
	readonly status: 200;
	readonly headers: OctokitResponse<unknown>['headers'];
	readonly data: [] & Partial<Record<Metadata, undefined>>;
	readonly url?: undefined;
};
export type PageOf<T> = T | EmptyPage;
export type Page = PageOf<OctokitResponse<unknown>>;
// The transport shares one mapper implementation across overloads that refine Page.
export type Mapper = { map(page: Page, done: () => void): unknown[] }['map'];

export type PreparedPaginationRequest = RequestInterface &
	((parameters: RequestParameters) => Promise<OctokitResponse<unknown[]>>);

export interface PaginationTransport {
	readonly request: RequestInterface;
	readonly iterate: (
		request: PreparedPaginationRequest,
		parameters: RequestParameters,
	) => AsyncIterable<Page>;
	readonly collect: (
		request: PreparedPaginationRequest,
		parameters: RequestParameters,
		mapper: Mapper | undefined,
	) => Promise<unknown[]>;
}

function signals(...values: Array<AbortSignal | undefined>): AbortSignal | undefined {
	const present = values.filter((value): value is AbortSignal => value !== undefined);
	return present.length > 1 ? AbortSignal.any(present) : present[0];
}

function requestMethodOfRoute(transport: PaginationTransport, route: Route): RequestInterface {
	if (Predicate.isString(route)) return transport.request;
	if (rawRequest in route) return route[rawRequest];
	return typeof route === 'function' ? route : transport.request;
}

function isEndpointOptionsRoute(route: Route): route is Options {
	return !Predicate.isString(route) && !(rawRequest in route) && typeof route !== 'function';
}

function restSignal(
	transport: PaginationTransport,
	route: Route,
	parameters?: Options,
): AbortSignal | undefined {
	return signals(
		requestMethodOfRoute(transport, route).endpoint.DEFAULTS.request?.signal,
		parameters?.request?.signal,
		isEndpointOptionsRoute(route) ? route.request?.signal : undefined,
	);
}

function prepare(
	transport: PaginationTransport,
	route: Route,
	parameters: Options | undefined,
	signal: AbortSignal,
): [PreparedPaginationRequest, RequestParameters] {
	const method = requestMethodOfRoute(transport, route);
	const options = Predicate.isString(route)
		? method.endpoint(route, parameters)
		: isEndpointOptionsRoute(route)
			? method.endpoint({ ...route, url: requestUrlOf(route, method.endpoint.DEFAULTS) })
			: method.endpoint({ ...parameters, url: requestUrlOf(parameters, method.endpoint.DEFAULTS) });
	const originalSignal = options.request?.signal;
	const combined = originalSignal ? AbortSignal.any([signal, originalSignal]) : signal;
	const guarded = requestOptions({ ...options }, combined);
	const prepared: PreparedPaginationRequest = method.defaults({
		method: options.method,
		url: options.url,
		request: guarded.request,
	});
	return [prepared, { ...options, request: guarded.request }];
}

type Data<T> = T extends { data: infer D } ? D : never;
type ArrayKeys<T> = { [K in keyof T]-?: T[K] extends unknown[] ? K : never }[keyof T];
type NormalizedData<D> = D extends { url: unknown }
	? D
	: D extends { total_count: unknown } | { total_commits: unknown }
		? [ArrayKeys<D>] extends [never]
			? D
			: D[ArrayKeys<D>] & Pick<D, Extract<keyof D, Metadata>>
		: D;
type Normalized<T> = T extends { data: infer D } ? Omit<T, 'data'> & { data: NormalizedData<D> } : never;
type Raw<M> = M extends { readonly [rawRequest]: infer R } ? R : M;
type MethodResponse<M> = 0 extends 1 & M
	? Page
	: Raw<M> extends RequestInterface
		? PageOf<Normalized<GetResponseTypeFromEndpointMethod<Raw<M>>>>
		: never;
type MethodParams<M> =
	Raw<M> extends (...args: infer P) => unknown ? Extract<P[0], Options | undefined> : never;
export type MethodInput = RequestInterface | { readonly [rawRequest]: RequestInterface };
type MapperOf<P, M extends unknown[]> = (page: P, done: () => void) => M;
type Item<D> = D extends readonly (infer I)[] ? I : D;
export type RouteParameters<R extends OctokitRoute> = R extends keyof Endpoints
	? Endpoints[R]['parameters']
	: RequestParameters;

type CollectedItems<P> = Item<Data<P>>[];
// Octokit's known route types intersect the item array with the whole wire payload.
type KnownRoutePageData<D> = D extends unknown[] ? Item<D>[] & Pick<D, Extract<keyof D, Metadata>> : D;
type PaginatingResponse<R extends keyof PaginatingEndpoints, P = PaginatingEndpoints[R]['response']> = PageOf<
	Omit<P, 'data'> & {
		data: KnownRoutePageData<Data<P>>;
	}
>;

type RouteResponse<R extends keyof Endpoints> = R extends keyof PaginatingEndpoints
	? PaginatingResponse<R>
	: PageOf<Normalized<Endpoints[R]['response']>>;
export type FallbackPage<T> = PageOf<OctokitResponse<unknown extends T ? unknown : T[]>>;

export type { CollectedItems, Data, MapperOf, MethodParams, MethodResponse, RouteResponse };

export function pageStream(transport: PaginationTransport, route: Route, parameters?: Options) {
	return fromIterator<Page>(
		(signal) => {
			const [request, options] = prepare(transport, route, parameters, signal);
			return transport.iterate(request, options);
		},
		restSignal(transport, route, parameters),
	);
}

export function itemStream(transport: PaginationTransport, route: Route, parameters?: Options) {
	return pageStream(transport, route, parameters).pipe(
		Stream.flatMap((page) =>
			Array.isArray(page.data) ? Stream.fromIterable(page.data) : Stream.succeed(page.data),
		),
	);
}

export function collectPages(
	transport: PaginationTransport,
	route: Route,
	parametersOrMapper?: Options | Mapper,
	mapper?: Mapper,
) {
	const parameters = Predicate.isFunction(parametersOrMapper) ? undefined : parametersOrMapper;
	const map = Predicate.isFunction(parametersOrMapper) ? parametersOrMapper : mapper;
	return operation(
		(signal) => {
			const [request, options] = prepare(transport, route, parameters, signal);
			return transport.collect(request, options, map);
		},
		restSignal(transport, route, parameters),
	);
}

export function paginationTransportOfClient(client: Client): PaginationTransport {
	return {
		request: client.request,
		iterate: (request, parameters) => client.paginate.iterator(request, parameters),
		collect: (request, parameters, mapper) =>
			mapper ? client.paginate(request, parameters, mapper) : client.paginate(request, parameters),
	};
}

export function bindPagination(client: Client) {
	const transport = paginationTransportOfClient(client);
	function pages<R extends keyof Endpoints>(
		route: R,
		parameters?: Endpoints[R]['parameters'],
	): Stream.Stream<RouteResponse<R>, OctokitError>;
	function pages<T>(options: EndpointOptions): Stream.Stream<FallbackPage<T>, OctokitError>;
	function pages<M extends MethodInput>(
		method: M,
		parameters?: MethodParams<M>,
	): Stream.Stream<MethodResponse<M>, OctokitError>;
	function pages<T, R extends OctokitRoute = OctokitRoute>(
		route: R,
		parameters?: RouteParameters<R>,
	): Stream.Stream<FallbackPage<T>, OctokitError>;
	function pages(route: Route, parameters?: Options): Stream.Stream<unknown, OctokitError> {
		return pageStream(transport, route, parameters);
	}
	function items<R extends keyof Endpoints>(
		route: R,
		parameters?: Endpoints[R]['parameters'],
	): Stream.Stream<Item<Data<RouteResponse<R>>>, OctokitError>;
	function items<T>(options: EndpointOptions): Stream.Stream<T, OctokitError>;
	function items<M extends MethodInput>(
		method: M,
		parameters?: MethodParams<M>,
	): Stream.Stream<Item<Data<MethodResponse<M>>>, OctokitError>;
	function items<T, R extends OctokitRoute = OctokitRoute>(
		route: R,
		parameters?: RouteParameters<R>,
	): Stream.Stream<T, OctokitError>;
	function items(route: Route, parameters?: Options): Stream.Stream<unknown, OctokitError> {
		return itemStream(transport, route, parameters);
	}
	function paginate<R extends keyof Endpoints, M extends unknown[]>(
		route: R,
		mapper: MapperOf<RouteResponse<R>, M>,
	): Effect.Effect<M[number][], OctokitError>;
	function paginate<R extends keyof Endpoints, M extends unknown[]>(
		route: R,
		parameters: Endpoints[R]['parameters'],
		mapper: MapperOf<RouteResponse<R>, M>,
	): Effect.Effect<M[number][], OctokitError>;
	function paginate<R extends keyof Endpoints>(
		route: R,
		parameters?: Endpoints[R]['parameters'],
	): Effect.Effect<CollectedItems<RouteResponse<R>>, OctokitError>;
	function paginate<T, M>(
		options: EndpointOptions,
		mapper: MapperOf<FallbackPage<T>, M[]>,
	): Effect.Effect<M[], OctokitError>;
	function paginate<T>(options: EndpointOptions): Effect.Effect<T[], OctokitError>;
	function paginate<M extends MethodInput, A extends unknown[]>(
		method: M,
		mapper: MapperOf<MethodResponse<M>, A>,
	): Effect.Effect<A[number][], OctokitError>;
	function paginate<M extends MethodInput, A extends unknown[]>(
		method: M,
		parameters: MethodParams<M>,
		mapper: MapperOf<MethodResponse<M>, A>,
	): Effect.Effect<A[number][], OctokitError>;
	function paginate<M extends MethodInput>(
		method: M,
		parameters?: MethodParams<M>,
	): Effect.Effect<CollectedItems<MethodResponse<M>>, OctokitError>;
	function paginate<T, R extends OctokitRoute = OctokitRoute>(
		route: R,
		parameters?: RouteParameters<R>,
	): Effect.Effect<T[], OctokitError>;
	function paginate(
		route: Route,
		parametersOrMapper?: Options | Mapper,
		mapper?: Mapper,
	): Effect.Effect<unknown[], OctokitError> {
		return collectPages(transport, route, parametersOrMapper, mapper);
	}
	return { paginate: Object.assign(paginate, { iterator: pages }), pages, items };
}

type Pagination = ReturnType<typeof bindPagination>;
export type PageStreams = Pagination['pages'];
export type ItemStreams = Pagination['items'];
export type Paginate = Pagination['paginate'];

export type GraphqlPaginator = Octokit['graphql']['paginate'];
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
