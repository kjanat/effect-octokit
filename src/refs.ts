import { Effect, Option, Redacted } from 'effect';
import type { RemoteOptions } from 'git-remote-refs';
import * as git from 'git-remote-refs';
import { GitHubError } from './index.ts';
import type { GitRepository } from './public-file.ts';
import { shaPattern } from './public-file.ts';

export { publicFileAtCommit } from './public-file.ts';
export type { GitRepository };

const githubWebOrigin = 'https://github.com';
const segment = /^[\w.-]+$/;
function remote<A>(repository: GitRepository, read: (url: string, options: RemoteOptions) => Promise<A>) {
	return Effect.tryPromise({
		try: (signal) => {
			const { owner, repo, userAgent } = repository;
			if (![owner, repo].every((part) => segment.test(part) && part !== '.' && part !== '..'))
				throw new Error('Invalid GitHub repository');
			const base = `${githubWebOrigin}/${owner}/${repo}.git`;
			return read(base, {
				signal,
				maxResponseBytes: 4194304,
				fetch: (url, init) => {
					if (url !== `${base}/info/refs?service=git-upload-pack` && url !== `${base}/git-upload-pack`)
						throw new Error('Unexpected Git endpoint');
					const headers = new Headers(init.headers);
					const auth = repository.auth;
					if (auth) {
						const token = typeof auth === 'string' ? auth : Redacted.value(auth);
						headers.set('authorization', `Basic ${btoa(`x-access-token:${token}`)}`);
					}
					if (userAgent) headers.set('user-agent', userAgent);
					return repository.fetch(url, { ...init, headers, credentials: 'omit', redirect: 'error' });
				},
			});
		},
		catch: () => new GitHubError({ message: 'Git read failed' }),
	}).pipe(
		Effect.timeoutOrElse({
			duration: '10 seconds',
			orElse: () => Effect.fail(new GitHubError({ message: 'Git read timed out' })),
		}),
	);
}

export function listRefs(repository: GitRepository, prefixes: readonly string[] = []) {
	return remote(repository, (url, options) => git.listRefs(url, { ...options, prefixes: [...prefixes] }));
}

export function getRef(repository: GitRepository, name: string) {
	return remote(repository, (url, options) => git.getRef(url, name, options));
}

export function branchExists(repository: GitRepository, branch: string) {
	return getRef(repository, `refs/heads/${branch}`).pipe(Effect.map((ref) => ref !== undefined));
}

export function defaultBranch(repository: GitRepository) {
	return listRefs(repository, ['HEAD']).pipe(
		Effect.map(({ refs, unborn }) => {
			const target = refs.get('HEAD')?.symrefTarget ?? unborn.get('HEAD');
			return target?.startsWith('refs/heads/') ? target.slice('refs/heads/'.length) : undefined;
		}),
	);
}

export function getObject(repository: GitRepository, oid: string) {
	return remote(repository, (url, options) => git.getObject(url, oid, options));
}

export function peel(repository: GitRepository, oid: string) {
	return remote(repository, (url, options) => git.peel(url, oid, options));
}

export function resolve(repository: GitRepository, name: string) {
	return remote(repository, (url, options) => git.resolve(url, name, options));
}

/** Best-effort commit for a raw content read. Ambiguous names require GitHub's resolution. */
export const refCommit = Effect.fnUntraced(
	function* (repository: GitRepository, name = 'HEAD') {
		if (shaPattern.test(name)) return Option.some(name);
		const result = yield* resolve(repository, name);
		if (result.kind !== 'ref' || result.others.length > 0) return Option.none<string>();
		return Option.some(result.ref.peeled ?? result.ref.oid);
	},
	Effect.orElseSucceed(() => Option.none<string>()),
);
