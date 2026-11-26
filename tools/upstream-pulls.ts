import { Console, Effect, Stream } from 'effect';
import { Octokit } from 'octokit';
import { runMain } from './runtime.ts';

export function openPulls(
	owner: string,
	repo: string,
	limit: number,
	options: ConstructorParameters<typeof Octokit>[0] = {},
) {
	return Stream.unwrap(
		Effect.gen(function* () {
			const signal = yield* Effect.abortSignal;
			const client = new Octokit({ ...options, request: { ...options.request, signal } });
			const pages = client.paginate.iterator('GET /repos/{owner}/{repo}/pulls', {
				owner,
				repo,
				state: 'open',
				per_page: Math.min(limit, 100),
			});
			return Stream.fromAsyncIterable(
				pages,
				(cause) => new Error(`Cannot list pull requests for ${owner}/${repo}`, { cause }),
			).pipe(
				Stream.map((page) => page.data),
				Stream.flattenIterable,
				Stream.take(limit),
			);
		}),
	);
}

if (import.meta.main)
	runMain(
		Effect.gen(function* () {
			const [repository = 'octokit/octokit.js', count = '10', ...extra] = process.argv.slice(2);
			const match = /^([\w.-]+)\/([\w.-]+)$/.exec(repository);
			const limit = Number(count);
			if (!match || !/^\d+$/.test(count) || !Number.isSafeInteger(limit) || limit < 1 || extra.length)
				return yield* Effect.fail(Error('Usage: bun tools/upstream-pulls.ts [owner/repo] [positive limit]'));

			yield* Stream.runForEach(
				openPulls(match[1], match[2], limit, { auth: process.env.GITHUB_TOKEN }),
				(pr) => Console.log(`#${pr.number}\t${pr.title}\t${pr.html_url}`),
			);
		}),
	);
