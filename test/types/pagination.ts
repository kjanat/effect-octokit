import type { Endpoints } from '@octokit/types';
import { expectTypeOf } from 'bun:test';
import type { Effect, Stream } from 'effect';
import type { Octokit } from 'octokit';
import { bindPagination } from '../../src/octokit/pagination/index.ts';
import { bindRest } from '../../src/octokit/rest/index.ts';

declare const raw: Octokit;
const { paginate, items, pages } = bindPagination(raw);
const parameters = { owner: 'octokit', repo: 'octokit.js' };
const pulled = items('GET /repos/{owner}/{repo}/pulls', parameters);
const typedItems: Stream.Stream<{ number: number }, unknown> = pulled;
const mapped = paginate('GET /repos/{owner}/{repo}/pulls', parameters, (page, done) => {
	done();
	return page.data.map((pull) => pull.number);
});
const typedMapped: Effect.Effect<number[], unknown> = mapped;
const method = bindRest(raw).pulls.list;
const methodItems: Stream.Stream<{ number: number }, unknown> = items(method, parameters);
const methodPages = pages(method, parameters);
void [typedItems, typedMapped, methodItems, methodPages];
// @ts-expect-error upstream rejects an invalid state
items('GET /repos/{owner}/{repo}/pulls', { ...parameters, state: 123 });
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
