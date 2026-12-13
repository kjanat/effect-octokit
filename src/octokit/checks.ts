import type { Endpoints } from '@octokit/types';
import type { Duration } from 'effect';
import { Data, Effect, Option } from 'effect';
import type { OctokitError } from '../index.ts';
import { GitHub } from '../index.ts';
import { composePaginateRest } from './pagination/compose.ts';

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
	OctokitError | PullRequestChecksTimedOut,
	GitHub
> = Effect.fn('GitHub.waitForPullRequestChecks')(function* (options: PullRequestChecksOptions) {
	const github = yield* GitHub;
	const { owner, repo, pull_number } = options;
	const raw = yield* github.use((client) => client);
	const currentHeadSha = github
		.request('GET /repos/{owner}/{repo}/pulls/{pull_number}', { owner, repo, pull_number })
		.pipe(Effect.map((response) => response.data.head.sha));
	let lastObservation = Option.none<PullRequestChecksObservation>();
	const pollUntilEveryCheckCompletes = Effect.gen(function* () {
		while (true) {
			const sha = yield* currentHeadSha;
			const [checks, statusHistoryNewestFirst] = yield* Effect.all(
				[
					composePaginateRest(raw, listCheckRunsForCommit, {
						owner,
						repo,
						ref: sha,
						filter: 'latest',
						per_page: 100,
					}),
					composePaginateRest(raw, listCommitStatusesForCommit, { owner, repo, ref: sha, per_page: 100 }),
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
