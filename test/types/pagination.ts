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
const metrics = items('GET /orgs/{org}/copilot/metrics', { org: 'octokit' });
const typedMetrics: Stream.Stream<{ date: string }, unknown> = metrics;
void typedMetrics;
