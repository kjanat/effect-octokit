import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Effect, Result } from 'effect';
import { makeApp } from '../../src/app.ts';
import {
	classifyRefUpdates,
	createSignedTag,
	GitHub,
	GitWriteError,
	makeGitHub,
	pushRefs,
} from '../../src/index.ts';

const repo = { owner: 'example', repo: 'project', token: 'installation-secret' };
const branch = 'refs/heads/dist',
	alias = 'refs/tags/v1',
	version = 'refs/tags/v1.1';
for (const mode of ['success', 'stale', 'rules', 'lost', 'unsupported', 'exists']) {
	test(`atomic push with Git receive-pack ${mode}`, async () => {
		const cwd = mkdtempSync(join(tmpdir(), 'octokit-push-'));
		try {
			const git = (args: string[], input?: string | Uint8Array) =>
				execFileSync('git', ['-c', 'user.name=CI', '-c', 'user.email=ci@example.com', ...args], {
					cwd,
					input,
				});
			const id = (args: string[], input?: string) => git(args, input).toString().trim();
			git(['init', '-q', '--bare', '--object-format=sha1']);
			const tree = id(['mktree'], '');
			const old = id(['commit-tree', tree, '-m', 'initial']);
			const next = id(['commit-tree', tree, '-p', old, '-m', 'release']);
			const tag = id(
				['mktag'],
				`object ${next}\ntype commit\ntag v1.1\ntagger CI <ci@example.com> 1700000000 +0000\n\nrelease\n`,
			);
			for (const ref of [alias, branch]) git(['update-ref', ref, old]);
			if (mode === 'rules')
				writeFileSync(join(cwd, 'hooks/pre-receive'), '#!/bin/sh\necho GH013: rules denied >&2\nexit 1\n', {
					mode: 0o755,
				});
			if (mode === 'unsupported') git(['config', 'receive.advertiseAtomic', 'false']);
			if (mode === 'exists') git(['update-ref', version, old]);
			const updates = [
				{ ref: branch, expected: old, oid: next },
				{ ref: version, expected: null, oid: tag },
				{ ref: alias, expected: mode === 'stale' ? next : old, oid: next },
			];
			let posts = 0;
			const result = await Effect.runPromise(
				Effect.result(
					pushRefs({ ...repo, updates }).pipe(
						Effect.provide(
							GitHub.layerToken(repo.token, {
								fetch: async (url, init) => {
									const req = new Request(url, init);
									expect(req.headers.get('authorization')).toBe(
										`Basic ${btoa(`x-access-token:${repo.token}`)}`,
									);
									expect(req.redirect).toBe('error');
									const ad = req.method === 'GET';
									if (!ad) posts++;
									const data = git(
										['receive-pack', '--stateless-rpc', ...(ad ? ['--advertise-refs'] : []), '.'],
										new Uint8Array(await req.arrayBuffer()),
									);
									if (!ad && mode === 'lost') throw new Error(repo.token);
									return new Response(
										ad ? Buffer.concat([Buffer.from('001f# service=git-receive-pack\n0000'), data]) : data,
										{
											headers: {
												'content-type': `application/x-git-receive-pack-${ad ? 'advertisement' : 'result'}`,
											},
										},
									);
								},
							}),
						),
					),
				),
			);
			expect(posts).toBe(mode === 'unsupported' ? 0 : 1);
			const landed = mode === 'success' || mode === 'lost';
			const snapshot = new Map(
				updates.map(({ ref }) => [ref, id(['for-each-ref', '--format=%(objectname)', ref]) || null]),
			);
			expect(snapshot.get(version)).toBe(landed ? tag : mode === 'exists' ? old : null);
			for (const ref of [alias, branch]) expect(snapshot.get(ref)).toBe(landed ? next : old);
			expect(classifyRefUpdates(updates, snapshot)).toBe(
				landed ? 'applied' : ['stale', 'exists'].includes(mode) ? 'conflict' : 'unchanged',
			);
			if (mode === 'success') expect(Result.isSuccess(result)).toBe(true);
			else {
				if (Result.isSuccess(result)) throw new Error('Expected failure');
				if (!(result.failure instanceof GitWriteError)) throw result.failure;
				expect(result.failure.message).not.toContain(repo.token);
				if (mode === 'lost') expect(result.failure.reason).toBe('UnknownOutcome');
				if (mode === 'rules') expect(result.failure.message).toContain('GH013');
				if (mode === 'stale') expect(result.failure.code).toBe('cas_conflict');
			}
		} finally {
			rmSync(cwd, { recursive: true, force: true });
		}
	});
}

test('invalid updates never contact GitHub', async () => {
	const oid = 'a'.repeat(40);
	const update = { ref: version, oid, expected: null };
	let requests = 0;
	for (const updates of [
		[update, update],
		[{ ...update, ref: 'refs/tags/bad..name' }],
		[{ ...update, oid: '0'.repeat(40) }],
		[{ ...update, expected: '0'.repeat(40) }],
	]) {
		const error = await Effect.runPromise(
			Effect.flip(
				pushRefs({ ...repo, updates }).pipe(
					Effect.provide(
						GitHub.layerToken(repo.token, {
							fetch: async () => {
								requests++;
								return new Response();
							},
						}),
					),
				),
			),
		);
		expect(error).toMatchObject({ reason: 'InvalidInput' });
	}
	expect(requests).toBe(0);
	expect(classifyRefUpdates([update], new Map())).toBe('unknown');
});

test('Git computes the same signed UTF-8 tag ID and REST must verify the exact object', async () => {
	const commit = 'a'.repeat(40);
	const input = {
		...repo,
		tag: 'v2',
		commit,
		message: 'Café',
		tagger: { name: 'CI', email: 'ci@example.com', seconds: 1700000000 },
	};
	const payload = `object ${commit}\ntype commit\ntag v2\ntagger CI <ci@example.com> 1700000000 +0000\n\nCafé\n`;
	const signature = '-----BEGIN PGP SIGNATURE-----\nfixture\n-----END PGP SIGNATURE-----';
	const oid = execFileSync('git', ['hash-object', '-t', 'tag', '--stdin'], {
		input: `${payload + signature}\n`,
	})
		.toString()
		.trim();
	for (const scenario of ['verified', 'mismatch', 'wrong-target', 'unverified']) {
		const client = await Effect.runPromise(
			makeGitHub({
				fetch: async (url, init) => {
					expect(url).toBe('https://api.github.com/repos/example/project/git/tags');
					const request = new Request(url, init);
					expect(request.method).toBe('POST');
					expect(await request.json()).toMatchObject({
						tag: 'v2',
						object: commit,
						type: 'commit',
						message: `Café\n${signature}\n`,
						tagger: { date: '2023-11-14T22:13:20Z' },
					});
					return Response.json(
						{
							sha: scenario === 'mismatch' ? commit : oid,
							tag: 'v2',
							object: { type: 'commit', sha: scenario === 'wrong-target' ? oid : commit },
							verification: { verified: scenario !== 'unverified' },
						},
						{ status: 201 },
					);
				},
			}),
		);
		const result = await Effect.runPromise(
			Effect.result(
				createSignedTag(input, (bytes) => {
					expect(bytes).toBe(payload);
					return Effect.succeed(signature);
				}).pipe(Effect.provideService(GitHub, client)),
			),
		);
		if (scenario === 'verified') expect(Result.getOrThrow(result)).toEqual({ oid, tag: 'v2', commit });
		else
			expect(
				Result.isFailure(result) && result.failure instanceof GitWriteError && result.failure.reason,
			).toBe(scenario === 'unverified' ? 'Unverified' : 'ObjectMismatch');
	}
});

test('pushes use the installation layer and never the App JWT', async () => {
	const requests: string[] = [];
	const app = await Effect.runPromise(
		makeApp({
			appId: 1,
			jwt: Effect.succeed('app-secret'),
			clientOptions: {
				fetch: async (url, init) => {
					requests.push(new Headers(init.headers).get('authorization') ?? '');
					if (url.endsWith('/access_tokens'))
						return Response.json({
							token: 'installation',
							expires_at: new Date(Date.now() + 3600000).toISOString(),
						});
					return new Response(null, { status: 403 });
				},
			},
		}),
	);
	const push = pushRefs({
		owner: 'example',
		repo: 'project',
		updates: [{ ref: alias, expected: null, oid: 'b'.repeat(40) }],
	});
	await Effect.runPromise(Effect.flip(push.pipe(Effect.provideService(GitHub, app.client))));
	await Effect.runPromise(
		Effect.flip(
			push.pipe(
				Effect.provide(
					GitHub.layerToken('private', {
						baseUrl: 'https://other.example',
						fetch: async () => {
							requests.push('unexpected');
							return new Response();
						},
					}),
				),
			),
		),
	);
	expect(requests).toEqual([]);
	await Effect.runPromise(Effect.flip(push.pipe(Effect.provide(app.installationLayer(1)))));
	expect(requests).toEqual(['Bearer app-secret', `Basic ${btoa('x-access-token:installation')}`]);
});

test('require report-status and leave uncertain atomic pushes to the caller', async () => {
	const packet = (line: string) => (line.length + 4).toString(16).padStart(4, '0') + line;
	const unpack = packet('unpack ok\n');
	const ok = packet('ok refs/tags/v1\n');
	const denied = packet('ng refs/heads/dist stale info\n');
	const update = { ref: alias, expected: null, oid: 'a'.repeat(40) };
	for (const [caps, response, reason] of [
		['atomic', '', 'Transport'],
		['atomic report-status side-band-64k', `${packet('\x03')}0000`, 'UnknownOutcome'],
		['atomic report-status', unpack + ok, 'UnknownOutcome'],
		['atomic report-status', `${unpack + ok + denied}0000`, 'UnknownOutcome'],
		['atomic report-status', `${unpack + ok}0000`, 'success'],
	] as const) {
		const methods: string[] = [];
		const layer = GitHub.layerToken(repo.token, {
			fetch: async (url, init) => {
				const method = new Request(url, init).method;
				methods.push(method);
				const advertise = method === 'GET';
				const line = `${'0'.repeat(40)} capabilities^{}\0${caps}\n`;
				return new Response(
					advertise ? `001f# service=git-receive-pack\n0000${packet(line)}0000` : response,
					{
						headers: {
							'content-type': `application/x-git-receive-pack-${advertise ? 'advertisement' : 'result'}`,
						},
					},
				);
			},
		});
		const updates = response.includes(denied) ? [update, { ...update, ref: branch }] : [update];
		const result = await Effect.runPromise(
			pushRefs({ ...repo, updates }).pipe(Effect.provide(layer), Effect.result),
		);
		expect(methods).toEqual(response ? ['GET', 'POST'] : ['GET']);
		if (reason === 'success') expect(Result.isSuccess(result)).toBe(true);
		else expect(Result.isFailure(result) && result.failure).toMatchObject({ reason });
	}
});
