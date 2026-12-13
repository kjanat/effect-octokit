import { Octokit } from '@octokit/core';
import { paginateRest } from '@octokit/plugin-paginate-rest';
import { Console, Effect, Stream } from 'effect';
import type { GitHubOptions } from '../src/index.ts';
import { classifyError, fromOctokit } from '../src/index.ts';
import { runMain } from './runtime.ts';

const PaginatedOctokit = Octokit.plugin(paginateRest);

export function openPulls(owner: string, repo: string, limit: number, options: GitHubOptions = {}) {
	return Stream.unwrap(
		Effect.gen(function* () {
			const client = yield* Effect.try({
				try: () => fromOctokit(new PaginatedOctokit(options)),
				catch: classifyError,
			});
			return client
				.items('GET /repos/{owner}/{repo}/pulls', {
					owner,
					repo,
					state: 'open',
					per_page: Math.min(limit, 100),
				})
				.pipe(
					Stream.take(limit),
					Stream.mapError((cause) => new Error(`Cannot list pull requests for ${owner}/${repo}`, { cause })),
				);
		}),
	);
}

if (import.meta.main) {
	runMain(
		Effect.gen(function* () {
			const [repository = 'octokit/octokit.js', count = '10', ...extra] = process.argv.slice(2);
			const match = /^([\w.-]+)\/([\w.-]+)$/.exec(repository);
			const limit = Number(count);
			if (!match || !/^\d+$/.test(count) || !Number.isSafeInteger(limit) || limit < 1 || extra.length) {
				return yield* Effect.fail(Error('Usage: bun tools/upstream-pulls.ts [owner/repo] [positive limit]'));
			}

			yield* Stream.runForEach(
				openPulls(match[1], match[2], limit, { auth: process.env.GITHUB_TOKEN }),
				(pr) => Console.log(`#${pr.number}\t${pr.title}\t${pr.html_url}`),
			);
		}),
	);
}
