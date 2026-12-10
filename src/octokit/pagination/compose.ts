import type { Octokit as OctokitCore } from '@octokit/core';
import type { PaginatingEndpoints } from '@octokit/plugin-paginate-rest';
import { composePaginateRest as upstreamComposePaginateRest } from '@octokit/plugin-paginate-rest';
import type {
	EndpointOptions,
	OctokitResponse,
	Route as OctokitRoute,
	RequestParameters,
} from '@octokit/types';
import type { Effect, Stream } from 'effect';
import type { OctokitError } from '../../effect/errors/index.ts';
import type {
	CollectedItems,
	Mapper,
	MapperOf,
	MethodInput,
	MethodParams,
	MethodResponse,
	Options,
	PageOf,
	PaginationTransport,
	Route,
	RouteResponse,
} from './index.ts';
import { collectPages, pageStream } from './index.ts';

type ComposeClient = OctokitCore;
type RouteParameters<R extends OctokitRoute> = R extends keyof PaginatingEndpoints
	? PaginatingEndpoints[R]['parameters']
	: RequestParameters;

function paginationTransportOfComposeClient(client: ComposeClient): PaginationTransport {
	return {
		request: client.request,
		iterate: (request, parameters) => upstreamComposePaginateRest.iterator(client, request, parameters),
		collect: (request, parameters, mapper) =>
			mapper
				? upstreamComposePaginateRest(client, request, parameters, mapper)
				: upstreamComposePaginateRest(client, request, parameters),
	};
}

function composedPages<R extends keyof PaginatingEndpoints>(
	client: ComposeClient,
	route: R,
	parameters?: PaginatingEndpoints[R]['parameters'],
): Stream.Stream<RouteResponse<R>, OctokitError>;
function composedPages<T>(
	client: ComposeClient,
	options: EndpointOptions,
): Stream.Stream<PageOf<OctokitResponse<T[]>>, OctokitError>;
function composedPages<M extends MethodInput>(
	client: ComposeClient,
	method: M,
	parameters?: MethodParams<M>,
): Stream.Stream<MethodResponse<M>, OctokitError>;
function composedPages<T, R extends OctokitRoute = OctokitRoute>(
	client: ComposeClient,
	route: R,
	parameters?: RouteParameters<R>,
): Stream.Stream<PageOf<OctokitResponse<T[]>>, OctokitError>;
function composedPages(
	client: ComposeClient,
	route: Route,
	parameters?: Options,
): Stream.Stream<unknown, OctokitError> {
	return pageStream(paginationTransportOfComposeClient(client), route, parameters);
}

function composedPaginate<R extends keyof PaginatingEndpoints, M extends unknown[]>(
	client: ComposeClient,
	route: R,
	mapper: MapperOf<RouteResponse<R>, M>,
): Effect.Effect<M[number][], OctokitError>;
function composedPaginate<R extends keyof PaginatingEndpoints, M extends unknown[]>(
	client: ComposeClient,
	route: R,
	parameters: PaginatingEndpoints[R]['parameters'],
	mapper: MapperOf<RouteResponse<R>, M>,
): Effect.Effect<M[number][], OctokitError>;
function composedPaginate<R extends keyof PaginatingEndpoints>(
	client: ComposeClient,
	route: R,
	parameters?: PaginatingEndpoints[R]['parameters'],
): Effect.Effect<CollectedItems<RouteResponse<R>>, OctokitError>;
function composedPaginate<T, M>(
	client: ComposeClient,
	options: EndpointOptions,
	mapper: MapperOf<PageOf<OctokitResponse<T[]>>, M[]>,
): Effect.Effect<M[], OctokitError>;
function composedPaginate<T>(
	client: ComposeClient,
	options: EndpointOptions,
): Effect.Effect<T[], OctokitError>;
function composedPaginate<M extends MethodInput, A extends unknown[]>(
	client: ComposeClient,
	method: M,
	mapper: MapperOf<MethodResponse<M>, A>,
): Effect.Effect<A[number][], OctokitError>;
function composedPaginate<M extends MethodInput, A extends unknown[]>(
	client: ComposeClient,
	method: M,
	parameters: MethodParams<M>,
	mapper: MapperOf<MethodResponse<M>, A>,
): Effect.Effect<A[number][], OctokitError>;
function composedPaginate<M extends MethodInput>(
	client: ComposeClient,
	method: M,
	parameters?: MethodParams<M>,
): Effect.Effect<CollectedItems<MethodResponse<M>>, OctokitError>;
function composedPaginate<T, R extends OctokitRoute = OctokitRoute>(
	client: ComposeClient,
	route: R,
	parameters?: RouteParameters<R>,
): Effect.Effect<T[], OctokitError>;
function composedPaginate(
	client: ComposeClient,
	route: Route,
	parametersOrMapper?: Options | Mapper,
	mapper?: Mapper,
): Effect.Effect<unknown[], OctokitError> {
	return collectPages(paginationTransportOfComposeClient(client), route, parametersOrMapper, mapper);
}

/** Effect and Stream forms of the standalone REST pagination plugin. */
export const composePaginateRest = Object.assign(composedPaginate, { iterator: composedPages });
export type ComposePaginateRest = typeof composePaginateRest;
export type ComposePageStreams = typeof composedPages;
