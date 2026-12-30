import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import manifest from '../package.json' with { type: 'json' };

const root = resolve(import.meta.dirname, '..');
const entries = Object.keys(manifest.exports)
	.filter((path) => path !== './package.json')
	.map((path) => [path, [[path, '*']]]);
entries.push(
	['client', [['.', 'makeGitHub']]],
	['runner', [['./actions', 'makeActionsClient']]],
	['request-token', [['./actions', 'requestActionsOidcToken']]],
	['raw-file', [['./files', 'publicFileAtCommit']]],
	['raw-via-refs', [['./refs', 'publicFileAtCommit']]],
	['git', [['./refs', 'listRefs']]],
	[
		'atomic-push',
		[
			['./git-publish', 'pushRefs'],
			['ply', 'createTransport, parseRefname, pushWithOptions, WORKER_LIMITS'],
		],
	],
	[
		'beepboop',
		[
			['.', 'GitHub, GitHubError, makeGitHub'],
			['./app', 'makeApp'],
			['./graphql', 'graphql, PageInfoForward'],
			['./refs', 'listRefs, getRef, resolve, defaultBranch, getObject, publicFileAtCommit, refCommit'],
			['./transport', 'boundedErrorBody, scopedFetch'],
			['./webhooks', 'verify'],
		],
	],
);

const requested = process.argv.slice(2);
for (const name of requested) {
	if (!entries.some(([label]) => label === name)) throw new Error(`Unknown Worker fixture ${name}`);
}
console.log('entry\tKiB\tgzip KiB\tmicro509 JS B\tgit-remote-refs JS B\tWasm B');
for (const [label, imports] of entries) {
	if (requested.length && !requested.includes(label)) continue;
	const cwd = mkdtempSync(join(root, '.worker-'));
	try {
		const source = imports.map(
			([path, names]) =>
				`import ${names === '*' ? '* as api' : `{${names}}`} from '${path === 'ply' ? path : manifest.name + path.slice(1)}';`,
		);
		// Keep every selected binding observable, even under minification.
		const bindings = imports.map(([, names]) => (names === '*' ? 'api' : names));
		source.push(
			`export default { fetch() { return Response.json([${bindings.join(',')}].map(Object.keys)) } }`,
		);
		writeFileSync(join(cwd, 'index.js'), source.join('\n'));
		const log = execFileSync(
			'wrangler',
			[
				'deploy',
				'index.js',
				'--dry-run',
				'--minify',
				'--name=measure-worker',
				'--compatibility-date=2026-01-01',
				'--outdir=out',
				'--metafile=meta.json',
			],
			{
				cwd,
				encoding: 'utf8',
				env: { ...process.env, NO_COLOR: '1', WRANGLER_SEND_METRICS: 'false' },
				stdio: 'pipe',
			},
		);
		const [, size, gzip] = log.match(/Total Upload: ([\d.]+) KiB \/ gzip: ([\d.]+) KiB/) ?? [];
		if (!gzip) throw new Error(log);
		const { outputs } = JSON.parse(readFileSync(join(cwd, 'meta.json'), 'utf8'));
		const inputs = Object.entries(outputs['out/index.js'].inputs);
		const bytes = (pkg) =>
			inputs.reduce(
				(sum, [path, input]) => sum + (path.includes(`node_modules/${pkg}/`) ? input.bytesInOutput : 0),
				0,
			);
		const wasm = readdirSync(join(cwd, 'out'))
			.filter((name) => name.endsWith('.wasm'))
			.reduce((sum, name) => sum + readFileSync(join(cwd, 'out', name)).length, 0);
		const crypto = bytes('micro509');
		const git = bytes('git-remote-refs');
		console.log([label, size, gzip, crypto, git, wasm].join('\t'));
		// Check both positive controls and exclusions. Wrangler can emit Wasm even with zero JS bytes.
		const needsCrypto = [
			'./actions',
			'./app',
			'./etag',
			'./oauth',
			'./oidc',
			'./webhooks',
			'beepboop',
		].includes(label);
		const needsGit = ['./refs', 'git', 'beepboop'].includes(label);
		if (
			Boolean(crypto) !== needsCrypto ||
			(label !== 'raw-via-refs' && (Boolean(git) !== needsGit || Boolean(wasm) !== needsGit))
		) {
			console.error(`Unexpected dependency footprint for ${String(label)}`);
			process.exitCode = 1;
		}
	} finally {
		rmSync(cwd, { recursive: true, force: true });
	}
}
