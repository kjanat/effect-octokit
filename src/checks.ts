import type { Duration } from 'effect';
import { Data, Effect, Option, Stream } from 'effect';
import type { Endpoints } from './generated/endpoints.ts';
import type { GitHubError } from './index.ts';
import { GitHub } from './index.ts';

export interface PullRequestChecksOptions {
	readonly owner: string;
	readonly repo: string;
	readonly pull_number: number;
	readonly interval?: Duration.Input;
	readonly timeout?: Duration.Input;
}

const listCheckRunsForCommit = 'GET /repos/{owner}/{repo}/commits/{ref}/check-runs';
const listCommitStatusesForCommit = 'GET /repos/{owner}/{repo}/commits/{ref}/statuses';
type CheckRun = Endpoints[typeof listCheckRunsForCommit]['response']['data']['check_runs'][number];
type CommitStatus = Endpoints[typeof listCommitStatusesForCommit]['response']['data'][number];

export interface PullRequestChecksObservation {
	readonly sha: string;
	readonly checks: ReadonlyArray<CheckRun>;
	readonly statuses: ReadonlyArray<CommitStatus>;
}

export class PullRequestChecksTimedOut extends Data.TaggedError('PullRequestChecksTimedOut')<{
	readonly lastObservation: Option.Option<PullRequestChecksObservation>;
}> {}

export const waitForPullRequestChecks: (
	options: PullRequestChecksOptions,
) => Effect.Effect<
	PullRequestChecksObservation & { readonly successful: boolean },
	GitHubError | PullRequestChecksTimedOut,
	GitHub
> = Effect.fn('GitHub.waitForPullRequestChecks')(function* (options: PullRequestChecksOptions) {
	const github = yield* GitHub;
	const { owner, repo, pull_number } = options;
	const currentHeadSha = github
		.request('GET /repos/{owner}/{repo}/pulls/{pull_number}', { owner, repo, pull_number })
		.pipe(Effect.map((response) => response.data.head.sha));
	let lastObservation = Option.none<PullRequestChecksObservation>();
	const pollUntilEveryCheckCompletes = Effect.gen(function* () {
		while (true) {
			const sha = yield* currentHeadSha;
			const [checks, statusHistoryNewestFirst] = yield* Effect.all(
				[
					Stream.runCollect(
						github.items(listCheckRunsForCommit, {
							owner,
							repo,
							ref: sha,
							filter: 'latest',
							per_page: 100,
						}),
					),
					Stream.runCollect(
						github.items(listCommitStatusesForCommit, { owner, repo, ref: sha, per_page: 100 }),
					),
				],
				{ concurrency: 2 },
			);
			const statusContextsSeen = new Set<string>();
			const statuses = statusHistoryNewestFirst.filter((status) => {
				if (statusContextsSeen.has(status.context)) return false;
				statusContextsSeen.add(status.context);
				return true;
			});
			lastObservation = Option.some({ sha, checks, statuses });
			if (
				checks.length + statuses.length > 0 &&
				checks.every((check) => check.status === 'completed') &&
				statuses.every((status) => status.state !== 'pending') &&
				(yield* currentHeadSha) === sha
			) {
				const successful =
					checks.every((check) => ['success', 'neutral', 'skipped'].includes(check.conclusion ?? '')) &&
					statuses.every((status) => status.state === 'success');
				return { sha, successful, checks, statuses };
			}
			yield* Effect.sleep(options.interval ?? '10 seconds');
		}
	});
	return yield* pollUntilEveryCheckCompletes.pipe(
		Effect.timeoutOrElse({
			duration: options.timeout ?? '15 minutes',
			orElse: () => Effect.fail(new PullRequestChecksTimedOut({ lastObservation })),
		}),
	);
});
