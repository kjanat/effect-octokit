import { expect, test } from 'bun:test';
import { Effect, Option } from 'effect';
import {
	publicBranchExists,
	publicDefaultBranch,
	publicFileAtCommit,
	publicRefCommit,
	publicRefs,
} from '../../src/public-repository.ts';

const sha = 'a'.repeat(40);
const repo = { owner: 'alice', repo: 'example' };
function packet(value: string) {
	return `${(new TextEncoder().encode(value).length + 5).toString(16).padStart(4, '0') + value}\n`;
}
test('public Git reads peel Unicode tags and reject ambiguous short names', async () => {
	const tag = packet(`${'b'.repeat(40)} refs/tags/café peeled:${sha}`);
	const branch = packet(`${sha} refs/heads/café`);
	let advertised = tag;
	const fetch = advertise(() => advertised);
	const resolve = () => Effect.runPromise(publicRefCommit({ ...repo, fetch }, 'café'));
	expect(await resolve()).toEqual(Option.some(sha));
	advertised += branch;
	expect(await resolve()).toEqual(Option.none());
});
test('public file reads enforce the size limit even without content-length', async () => {
	let data = 'abc';
	const fetch = async () => new Response(data);
	const load = () => Effect.runPromise(publicFileAtCommit({ ...repo, fetch }, sha, 'a/b.txt'));
	expect(await load()).toEqual(Option.some('abc'));
	data = 'a'.repeat(1048577);
	expect(await load()).toEqual(Option.none());
});

function advertise(lines: () => string) {
	return async (url: string, init: RequestInit) => {
		if (url.endsWith('/info/refs?service=git-upload-pack'))
			return new Response(
				`${packet('version 2') + packet('ls-refs=unborn') + packet('object-format=sha1')}0000`,
				{ headers: { 'content-type': 'application/x-git-upload-pack-advertisement' } },
			);
		expect(url).toBe('https://github.com/alice/example.git/git-upload-pack');
		expect(new Headers(init.headers).has('authorization')).toBe(false);
		return new Response(`${lines()}0000`, {
			headers: { 'content-type': 'application/x-git-upload-pack-result' },
		});
	};
}
test('default branch includes unborn HEAD and branch checks match exactly', async () => {
	let lines = packet(`${sha} HEAD symref-target:refs/heads/team/main`);
	const repository = { ...repo, fetch: advertise(() => lines) };
	expect(await Effect.runPromise(publicDefaultBranch(repository))).toBe('team/main');
	lines = packet('unborn HEAD symref-target:refs/heads/master');
	expect(await Effect.runPromise(publicDefaultBranch(repository))).toBe('master');
	lines = packet(`${sha} refs/heads/team/main`);
	expect(await Effect.runPromise(publicBranchExists(repository, 'team/main'))).toBe(true);
	expect(await Effect.runPromise(publicBranchExists(repository, 'team'))).toBe(false);
	expect((await Effect.runPromise(publicRefs(repository, ['refs/heads/']))).refs.size).toBe(1);
});
