import { expectTypeOf } from 'bun:test';
import type { PaginatingEndpoints } from '@octokit/plugin-paginate-rest';
import type { Endpoints } from '@octokit/types';
import type { Effect, Stream } from 'effect';
import type { Octokit } from 'octokit';
import type { OctokitError } from '../../src/effect/errors/index.ts';
import { bindPagination } from '../../src/octokit/pagination/index.ts';
import { composePaginateRest } from '../../src/octokit/plugins/index.ts';
import { bindRest } from '../../src/octokit/rest/index.ts';
import { expectEffect, expectStream } from './assertions.ts';

declare const raw: Octokit;
const { paginate, items, pages } = bindPagination(raw);
const parameters = { owner: 'octokit', repo: 'octokit.js' };
const pulled = items('GET /repos/{owner}/{repo}/pulls', parameters);
const typedItems: Stream.Stream<{ number: number }, OctokitError> = pulled;
const mapped = paginate('GET /repos/{owner}/{repo}/pulls', parameters, (page, done) => {
	done();
	return page.data.map((pull) => pull.number);
});
const typedMapped: Effect.Effect<number[], OctokitError> = mapped;
const method = bindRest(raw).pulls.list;
const methodItems: Stream.Stream<{ number: number }, OctokitError> = items(method, parameters);
const methodPages = pages(method, parameters);

export { methodItems, methodPages, typedItems, typedMapped };

// @ts-expect-error upstream rejects an invalid state
expectStream(items('GET /repos/{owner}/{repo}/pulls', { ...parameters, state: 123 }));
const variablesRoute = 'GET /repos/{owner}/{repo}/agents/variables';
const variables = items(variablesRoute, parameters);
type Variable = Endpoints[typeof variablesRoute]['response']['data']['variables'][number];
expectTypeOf<Stream.Success<typeof variables>>().toEqualTypeOf<Variable>();

const metricsParams = { org: 'octokit' };
const metricsByRoute = items('GET /orgs/{org}/copilot/metrics', metricsParams);
expectTypeOf<Stream.Success<typeof metricsByRoute>>().toBeUnknown();
const metricsMethod = raw.rest.copilot.copilotMetricsForOrganization;
const metricsByMethod = items(metricsMethod, metricsParams);
type Metric = Awaited<ReturnType<typeof metricsMethod>>['data'][number];
expectTypeOf<Stream.Success<typeof metricsByMethod>>().toEqualTypeOf<Metric>();

const composeRoute = 'GET /agents/tasks';
const composed = composePaginateRest(raw, composeRoute);
const composedPages = composePaginateRest.iterator(raw, composeRoute);
type Task = Endpoints[typeof composeRoute]['response']['data']['tasks'][number];
expectTypeOf<Effect.Success<typeof composed>>().toEqualTypeOf<Task[]>();
expectTypeOf<Stream.Success<typeof composedPages>['data'][number]>().toEqualTypeOf<Task>();
const composedMapped = composePaginateRest(
	raw,
	'GET /repos/{owner}/{repo}/pulls',
	parameters,
	(page, done) => {
		done();
		return page.data.map((pull) => pull.number);
	},
);
expectTypeOf<Effect.Success<typeof composedMapped>>().toEqualTypeOf<number[]>();
// @ts-expect-error upstream rejects an invalid state
expectEffect(composePaginateRest(raw, 'GET /repos/{owner}/{repo}/pulls', { ...parameters, state: 123 }));

const repositoryRoute = 'GET /repositories';
const repositoryMethod = raw.rest.repos.listPublic;
const repositoryParameters = { since: 2 };
const mapRepositoryPage = (): [string, number] => ['first', 1];
const mappedRoute = paginate(repositoryRoute, mapRepositoryPage);
const mappedRouteWithParameters = paginate(repositoryRoute, repositoryParameters, mapRepositoryPage);
const mappedMethod = paginate(repositoryMethod, mapRepositoryPage);
const mappedMethodWithParameters = paginate(repositoryMethod, repositoryParameters, mapRepositoryPage);
const composedMappedRoute = composePaginateRest(raw, repositoryRoute, mapRepositoryPage);
const composedMappedRouteWithParameters = composePaginateRest(
	raw,
	repositoryRoute,
	repositoryParameters,
	mapRepositoryPage,
);
const composedMappedMethod = composePaginateRest(raw, repositoryMethod, mapRepositoryPage);
const composedMappedMethodWithParameters = composePaginateRest(
	raw,
	repositoryMethod,
	repositoryParameters,
	mapRepositoryPage,
);

type MappedRepositories = Array<string | number>;
expectTypeOf<Effect.Success<typeof mappedRoute>>().toEqualTypeOf<MappedRepositories>();
expectTypeOf<Effect.Success<typeof mappedRouteWithParameters>>().toEqualTypeOf<MappedRepositories>();
expectTypeOf<Effect.Success<typeof mappedMethod>>().toEqualTypeOf<MappedRepositories>();
expectTypeOf<Effect.Success<typeof mappedMethodWithParameters>>().toEqualTypeOf<MappedRepositories>();
expectTypeOf<Effect.Success<typeof composedMappedRoute>>().toEqualTypeOf<MappedRepositories>();
expectTypeOf<Effect.Success<typeof composedMappedRouteWithParameters>>().toEqualTypeOf<MappedRepositories>();
expectTypeOf<Effect.Success<typeof composedMappedMethod>>().toEqualTypeOf<MappedRepositories>();
expectTypeOf<Effect.Success<typeof composedMappedMethodWithParameters>>().toEqualTypeOf<MappedRepositories>();

const searchRoute = 'GET /search/issues';
const searchMethod = raw.rest.search.issuesAndPullRequests;
const query = { q: 'a' };
type SearchItem = PaginatingEndpoints[typeof searchRoute]['response']['data'][number];
type SearchMethodItem = Awaited<ReturnType<typeof searchMethod>>['data']['items'][number];
const searchItemsByRoute = paginate(searchRoute, query);
const searchItemsByMethod = paginate(searchMethod, query);
const composedSearchItemsByRoute = composePaginateRest(raw, searchRoute, query);
const composedSearchItemsByMethod = composePaginateRest(raw, searchMethod, query);
expectTypeOf<Effect.Success<typeof searchItemsByRoute>>().toEqualTypeOf<SearchItem[]>();
expectTypeOf<Effect.Success<typeof searchItemsByMethod>>().toEqualTypeOf<SearchMethodItem[]>();
expectTypeOf<Effect.Success<typeof composedSearchItemsByRoute>>().toEqualTypeOf<SearchItem[]>();
expectTypeOf<Effect.Success<typeof composedSearchItemsByMethod>>().toEqualTypeOf<SearchMethodItem[]>();

const searchPagesByRoute = pages(searchRoute, query);
const searchPagesByMethod = pages(searchMethod, query);
const composedSearchPagesByRoute = composePaginateRest.iterator(raw, searchRoute, query);
const composedSearchPagesByMethod = composePaginateRest.iterator(raw, searchMethod, query);
expectTypeOf<Stream.Success<typeof searchPagesByRoute>['data']>().toHaveProperty('total_count');
expectTypeOf<Stream.Success<typeof searchPagesByMethod>['data']>().toHaveProperty('total_count');
expectTypeOf<Stream.Success<typeof composedSearchPagesByRoute>['data']>().toHaveProperty('total_count');
expectTypeOf<Stream.Success<typeof composedSearchPagesByMethod>['data']>().toHaveProperty('total_count');

expectTypeOf<Stream.Success<typeof searchPagesByRoute>['data']>().not.toHaveProperty('items');
expectTypeOf<Stream.Success<typeof composedSearchPagesByRoute>['data']>().not.toHaveProperty('items');

expectTypeOf<Stream.Success<typeof searchPagesByRoute>['url']>().toEqualTypeOf<string | undefined>();
expectTypeOf<Stream.Success<typeof composedSearchPagesByMethod>['data']['total_count']>().toEqualTypeOf<
	number | undefined
>();
const meta = raw.rest.meta.get;
type Meta = Awaited<ReturnType<typeof meta>>['data'];
const collectedMeta = paginate(meta);
const composedMeta = composePaginateRest(raw, meta);
expectTypeOf<Effect.Success<typeof collectedMeta>>().toEqualTypeOf<Meta[]>();
expectTypeOf<Effect.Success<typeof composedMeta>>().toEqualTypeOf<Meta[]>();

const metaRoute = pages('GET /meta');
const composedMetaRoute = composePaginateRest.iterator(raw, 'GET /meta');
expectTypeOf<Stream.Success<typeof metaRoute>['data']>().toEqualTypeOf<
	Stream.Success<typeof composedMetaRoute>['data']
>();
type RouteMeta = import('@octokit/types').Endpoints['GET /meta']['response']['data'];
expectTypeOf<Exclude<Stream.Success<typeof metaRoute>['data'], unknown[]>>().toEqualTypeOf<RouteMeta>();
const metaOptions = pages(meta.endpoint.merge({}));
expectTypeOf<Stream.Success<typeof metaOptions>['data']>().toBeUnknown();

export const mappedEndpointOptions = paginate(meta.endpoint.merge({}), (page) => {
	expectTypeOf(page.data).toBeUnknown();
	return [page.status];
});
export const composedMappedEndpointOptions = composePaginateRest(raw, meta.endpoint.merge({}), (page) => {
	expectTypeOf(page.data).toBeUnknown();
	return [page.status];
});
