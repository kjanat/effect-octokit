import { Effect, Schema } from 'effect';
import { Base64 } from 'effect/encoding';
import { GitHub, GitHubError } from './index.ts';

export type { GitRepository } from './public-file.ts';
export { publicFileAtCommit } from './public-file.ts';

export interface TextFileState {
	readonly content: string | null;
	readonly sha: string | null;
}

export interface TextFileOptions<E = never, R = never> {
	readonly owner: string;
	readonly repo: string;
	readonly path: string;
	readonly message: string;
	readonly branch?: string;
	readonly author?: { name: string; email: string };
	readonly committer?: { name: string; email: string };
	readonly content: string | null | ((state: TextFileState) => Effect.Effect<string | null, E, R>);
}

const decodeFile = Schema.decodeUnknownEffect(
	Schema.Struct({
		type: Schema.Literal('file'),
		sha: Schema.NonEmptyString,
		encoding: Schema.optional(Schema.Literal('base64')),
		content: Schema.Uint8ArrayFromBase64,
	}),
);

const readFile = Effect.fnUntraced(function* (input: {
	owner: string;
	repo: string;
	path: string;
	ref?: string;
}) {
	const github = yield* GitHub;
	const response = yield* github.request('GET /repos/{owner}/{repo}/contents/{path}', input).pipe(
		Effect.catchIf(
			(error) => error.status === 404,
			() => Effect.succeed(null),
		),
	);
	if (!response) return { sha: null, content: null };
	const file = yield* decodeFile(response.data).pipe(
		Effect.mapError(() => new GitHubError({ message: 'Expected a file with base64 content' })),
	);
	const content = yield* Effect.try({
		try: () => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(file.content),
		catch: () => new GitHubError({ message: 'Expected a UTF-8 text file' }),
	});
	return { sha: file.sha, content };
});

/** Commit changes against the SHA read from GitHub. Returning null deletes an existing file. */
export const updateTextFile = Effect.fn('GitHub.updateTextFile')(function* <E = never, R = never>(
	options: TextFileOptions<E, R>,
) {
	const { owner, repo, path, message, branch, author, committer, content } = options;
	const target = { owner, repo, path };
	const current = yield* readFile(branch === undefined ? target : { ...target, ref: branch });
	const next = typeof content === 'function' ? yield* content(current) : content;
	if (next !== null && next === current.content) return { updated: false, deleted: false } as const;
	const github = yield* GitHub;
	const data = { ...target, message, branch, author, committer };
	if (next === null) {
		if (current.sha === null) return { updated: false, deleted: false } as const;
		const response = yield* github.request('DELETE /repos/{owner}/{repo}/contents/{path}', {
			...data,
			sha: current.sha,
		});
		return { updated: true, deleted: true, response } as const;
	}
	const response = yield* github.request('PUT /repos/{owner}/{repo}/contents/{path}', {
		...data,
		sha: current.sha ?? undefined,
		content: Base64.encode(next),
	});
	return { updated: true, deleted: false, response } as const;
});
