import type { PaginatingEndpoints } from '@octokit/plugin-paginate-rest';
import { composePaginateRest as upstreamComposePaginateRest } from '@octokit/plugin-paginate-rest';
import type {
	EndpointOptions,
	OctokitResponse,
	Route as OctokitRoute,
	RequestParameters,
} from '@octokit/types';
import type { Effect, Stream } from 'effect';
import type { Octokit } from 'octokit';
import type { OctokitError } from '../../effect/errors/index.ts';
import type {
	Client,
	Data,
	Mapper,
	MapperOf,
	MethodInput,
	MethodParams,
	MethodResponse,
	Options,
	Page,
	Route,
} from './index.ts';
import { bindPagination } from './index.ts';

type ComposeClient = Pick<Octokit, 'request'>;
export interface ComposePageStreams {
	<R extends keyof PaginatingEndpoints>(
		client: ComposeClient,
		route: R,
		parameters?: PaginatingEndpoints[R]['parameters'],
	): Stream.Stream<OctokitResponse<Data<PaginatingEndpoints[R]['response']>>, OctokitError>;
	<T>(client: ComposeClient, options: EndpointOptions): Stream.Stream<OctokitResponse<T[]>, OctokitError>;
	<M extends MethodInput>(
		client: ComposeClient,
		method: M,
		parameters?: MethodParams<M>,
	): Stream.Stream<MethodResponse<M>, OctokitError>;
	<T, R extends OctokitRoute = OctokitRoute>(
		client: ComposeClient,
		route: R,
		parameters?: R extends keyof PaginatingEndpoints
			? PaginatingEndpoints[R]['parameters']
			: RequestParameters,
	): Stream.Stream<OctokitResponse<T[]>, OctokitError>;
}
export interface ComposePaginateRest {
	<R extends keyof PaginatingEndpoints, M extends unknown[]>(
		client: ComposeClient,
		route: R,
		mapper: MapperOf<PaginatingEndpoints[R]['response'], M>,
	): Effect.Effect<M, OctokitError>;
	<R extends keyof PaginatingEndpoints, M extends unknown[]>(
		client: ComposeClient,
		route: R,
		parameters: PaginatingEndpoints[R]['parameters'],
		mapper: MapperOf<PaginatingEndpoints[R]['response'], M>,
	): Effect.Effect<M, OctokitError>;
	<R extends keyof PaginatingEndpoints>(
		client: ComposeClient,
		route: R,
		parameters?: PaginatingEndpoints[R]['parameters'],
	): Effect.Effect<Data<PaginatingEndpoints[R]['response']>, OctokitError>;
	<T, M>(
		client: ComposeClient,
		options: EndpointOptions,
		mapper: MapperOf<OctokitResponse<T[]>, M[]>,
	): Effect.Effect<M[], OctokitError>;
	<T>(client: ComposeClient, options: EndpointOptions): Effect.Effect<T[], OctokitError>;
	<M extends MethodInput, A extends unknown[]>(
		client: ComposeClient,
		method: M,
		mapper: MapperOf<MethodResponse<M>, A>,
	): Effect.Effect<A, OctokitError>;
	<M extends MethodInput, A extends unknown[]>(
		client: ComposeClient,
		method: M,
		parameters: MethodParams<M>,
		mapper: MapperOf<MethodResponse<M>, A>,
	): Effect.Effect<A, OctokitError>;
	<M extends MethodInput>(
		client: ComposeClient,
		method: M,
		parameters?: MethodParams<M>,
	): Effect.Effect<Data<MethodResponse<M>>, OctokitError>;
	<T, R extends OctokitRoute = OctokitRoute>(
		client: ComposeClient,
		route: R,
		parameters?: R extends keyof PaginatingEndpoints
			? PaginatingEndpoints[R]['parameters']
			: RequestParameters,
	): Effect.Effect<T[], OctokitError>;
	iterator: ComposePageStreams;
}

function composeBinding(client: ComposeClient) {
	const paginate = Object.assign(
		(route: Route, parameters?: Options, mapper?: Mapper) =>
			upstreamComposePaginateRest(client as never, route as never, parameters as never, mapper as never),
		{
			iterator: (route: Route, parameters?: Options) =>
				upstreamComposePaginateRest.iterator(client as never, route as never, parameters as never),
		},
	);
	return bindPagination({ request: client.request, paginate: paginate as unknown as Client['paginate'] });
}

/** Effect and Stream forms of the standalone REST pagination plugin. */
export const composePaginateRest: ComposePaginateRest = Object.assign(
	(client: ComposeClient, route: Route, parameters?: Options | Mapper, mapper?: Mapper) =>
		(
			composeBinding(client).paginate as unknown as (
				route: Route,
				parameters?: Options | Mapper,
				mapper?: Mapper,
			) => Effect.Effect<unknown[], OctokitError>
		)(route, parameters, mapper),
	{
		iterator: (client: ComposeClient, route: Route, parameters?: Options) =>
			(
				composeBinding(client).pages as unknown as (
					route: Route,
					parameters?: Options,
				) => Stream.Stream<Page, OctokitError>
			)(route, parameters),
	},
) as ComposePaginateRest;
