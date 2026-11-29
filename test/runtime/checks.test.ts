import { describe, expect, test } from 'bun:test';
import { Effect, Option } from 'effect';
import { GitHub, waitForPullRequestChecks } from '../../src/index.ts';

const wait = waitForPullRequestChecks({
	owner: 'a',
	repo: 'b',
	pull_number: 1,
	interval: 1,
	timeout: '3 seconds',
});
const withFetch = (fetch: (url: string, init: RequestInit) => Promise<Response>) =>
	GitHub.layer({ request: { fetch }, retry: { enabled: false }, throttle: { enabled: false } });

function reply(url: string, data: unknown, headers?: Record<string, string>) {
	return Object.defineProperty(Response.json(data, { headers }), 'url', { value: url });
}

describe('PR checks', () => {
	test('waits through empty and pending rounds and reports failed checks on later pages', async () => {
		let rounds = 0;
		const layer = withFetch(async (url) => {
			const u = new URL(url);
			if (u.pathname.endsWith('/pulls/1')) return reply(url, { head: { sha: 'sha' } });
			if (u.pathname.endsWith('/statuses')) return reply(url, []);
			if (u.searchParams.has('page'))
				return reply(url, { total_count: 2, check_runs: [{ status: 'completed', conclusion: 'failure' }] });
			rounds++;
			if (rounds === 1) return reply(url, { total_count: 0, check_runs: [] });
			if (rounds === 2)
				return reply(url, { total_count: 1, check_runs: [{ status: 'in_progress', conclusion: null }] });
			u.searchParams.set('page', '2');
			return reply(
				url,
				{ total_count: 2, check_runs: [{ status: 'completed', conclusion: 'success' }] },
				{ link: `<${u.href}>; rel="next"` },
			);
		});
		const summary = await Effect.runPromise(wait.pipe(Effect.provide(layer)));
		expect(rounds).toBe(3);
		expect(summary.checks).toHaveLength(2);
		expect(summary.successful).toBe(false);
	});
	test('times out an active fetch and forwards the interruption', async () => {
		const { promise: started, resolve: ready } = Promise.withResolvers<void>();
		let signal: AbortSignal | null | undefined;
		const layer = withFetch(async (_url, init) => {
			signal = init.signal;
			ready();
			return new Promise<Response>((_, reject) =>
				init.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true }),
			);
		});
		const result = Effect.runPromise(
			waitForPullRequestChecks({ owner: 'a', repo: 'b', pull_number: 1, timeout: 100 }).pipe(
				Effect.provide(layer),
				Effect.flip,
			),
		);
		await started;
		const failure = await result;
		expect(failure._tag).toBe('PullRequestChecksTimedOut');
		if (failure._tag !== 'PullRequestChecksTimedOut') throw Error('expected a checks timeout');
		expect(Option.isNone(failure.lastObservation)).toBe(true);
		expect(signal?.aborted).toBe(true);
	});
	test('a timeout reports the last observed head when it has no checks or statuses', async () => {
		const layer = withFetch(async (url) => {
			const u = new URL(url);
			if (u.pathname.endsWith('/pulls/1')) return reply(url, { head: { sha: 'no-ci' } });
			if (u.pathname.endsWith('/statuses')) return reply(url, []);
			return reply(url, { total_count: 0, check_runs: [] });
		});
		const failure = await Effect.runPromise(
			waitForPullRequestChecks({ owner: 'a', repo: 'b', pull_number: 1, interval: 1, timeout: 50 }).pipe(
				Effect.provide(layer),
				Effect.flip,
			),
		);
		expect(failure._tag).toBe('PullRequestChecksTimedOut');
		if (failure._tag !== 'PullRequestChecksTimedOut') throw Error('expected a checks timeout');
		expect(Option.getOrThrow(failure.lastObservation)).toEqual({ sha: 'no-ci', checks: [], statuses: [] });
	});
	test('a timeout reports the checks and newest statuses that were still pending', async () => {
		const layer = withFetch(async (url) => {
			const u = new URL(url);
			if (u.pathname.endsWith('/pulls/1')) return reply(url, { head: { sha: 'busy' } });
			if (u.pathname.endsWith('/statuses'))
				return reply(url, [
					{ context: 'ci', state: 'pending' },
					{ context: 'ci', state: 'success' },
				]);
			return reply(url, { total_count: 1, check_runs: [{ status: 'queued', conclusion: null }] });
		});
		const failure = await Effect.runPromise(
			waitForPullRequestChecks({ owner: 'a', repo: 'b', pull_number: 1, interval: 1, timeout: 50 }).pipe(
				Effect.provide(layer),
				Effect.flip,
			),
		);
		if (failure._tag !== 'PullRequestChecksTimedOut') throw Error('expected a checks timeout');
		const observation = Option.getOrThrow(failure.lastObservation);
		expect(observation.sha).toBe('busy');
		expect(observation.checks.map((check) => check.status)).toEqual(['queued']);
		expect(observation.statuses.map((status) => status.state)).toEqual(['pending']);
	});
});
