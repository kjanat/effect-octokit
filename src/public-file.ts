import { Effect, Option, Stream } from 'effect';
import type { GitHubOptions } from './index.ts';
import { GitHubError, makeGitHub } from './index.ts';
import { scopedFetch } from './transport.ts';

export interface GitRepository {
	readonly owner: string;
	readonly repo: string;
	readonly fetch: NonNullable<GitHubOptions['fetch']>;
	readonly userAgent?: string;
	readonly auth?: GitHubOptions['auth'];
}

export const shaPattern = /^[0-9a-f]{40}$/;
const githubRawContentOrigin = 'https://raw.githubusercontent.com';
const contentsLimit = 1_048_576;

// Read from the public CDN without spending an installation's API quota.
const publicBytes = Effect.fnUntraced(function* (
	repository: GitRepository,
	baseUrl: string,
	route: string,
	parameters: Record<string, unknown>,
	limit: number,
) {
	const client = yield* makeGitHub({
		fetch: yield* scopedFetch(repository.fetch, 10000),
		userAgent: repository.userAgent,
		followRedirects: false,
		baseUrl,
		headers: { accept: '*/*' },
		decodeErrorBody: () => Effect.undefined,
		afterResponse: (response) =>
			response.status === 200 && !(Number(response.headers['content-length']) > limit)
				? Effect.void
				: Effect.fail(new GitHubError({ message: 'Unexpected public GitHub response' })),
	});
	let size = 0;
	const chunks = yield* client.bodyStream(route, parameters).pipe(
		Stream.mapEffect((chunk) => {
			size += chunk.byteLength;
			return size > limit
				? Effect.fail(new GitHubError({ message: 'Public GitHub response too large' }))
				: Effect.succeed(chunk);
		}),
		Stream.runCollect,
	);
	const bytes = new Uint8Array(size);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return bytes;
});

export const publicFileAtCommit = Effect.fnUntraced(
	function* (repository: GitRepository, commit: string, path: string) {
		if (!shaPattern.test(commit)) return Option.none<string>();
		const bytes = yield* publicBytes(
			repository,
			githubRawContentOrigin,
			'GET /{owner}/{repo}/{commit}/{path}',
			{
				owner: repository.owner,
				repo: repository.repo,
				commit,
				path,
			},
			contentsLimit,
		);
		return Option.some(yield* Effect.try(() => new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
	},
	Effect.scoped,
	Effect.timeout('10 seconds'),
	Effect.orElseSucceed(() => Option.none<string>()),
);
