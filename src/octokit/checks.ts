import type { Duration } from 'effect';
import { Effect, Stream } from 'effect';
import { GitHub } from '../index.ts';

export interface PullRequestChecksOptions {
	readonly owner: string;
	readonly repo: string;
	readonly pull_number: number;
	readonly interval?: Duration.Input;
	readonly timeout?: Duration.Input;
}

/** Follow the PR head, collecting the latest check runs and commit statuses for each observed SHA. */
export const waitForPullRequestChecks = Effect.fn('GitHub.waitForPullRequestChecks')(function* (
	options: PullRequestChecksOptions,
) {
	const github = yield* GitHub;
	const { owner, repo, pull_number } = options;
	const head = github.rest.pulls
		.get({ owner, repo, pull_number })
		.pipe(Effect.map((response) => response.data.head.sha));
	const poll = Effect.gen(function* () {
		while (true) {
			const ref = yield* head;
			const [checks, history] = yield* Effect.all(
				[
					Stream.runCollect(
						github.items('GET /repos/{owner}/{repo}/commits/{ref}/check-runs', {
							owner,
							repo,
							ref,
							filter: 'latest',
							per_page: 100,
						}),
					),
					Stream.runCollect(
						github.items('GET /repos/{owner}/{repo}/commits/{ref}/statuses', {
							owner,
							repo,
							ref,
							per_page: 100,
						}),
					),
				],
				{ concurrency: 2 },
			);
			// The statuses endpoint returns newest first. An earlier pending state must not hide its successor.
			const contexts = new Set<string>();
			const statuses = history.filter((status) => {
				if (contexts.has(status.context)) return false;
				contexts.add(status.context);
				return true;
			});
			if (
				checks.length + statuses.length > 0 &&
				checks.every((check) => check.status === 'completed') &&
				statuses.every((status) => status.state !== 'pending') &&
				(yield* head) === ref
			) {
				const successful =
					checks.every((check) => ['success', 'neutral', 'skipped'].includes(check.conclusion ?? '')) &&
					statuses.every((status) => status.state === 'success');
				return { sha: ref, successful, checks, statuses };
			}
			yield* Effect.sleep(options.interval ?? '10 seconds');
		}
	});
	return yield* poll.pipe(Effect.timeout(options.timeout ?? '15 minutes'));
});
