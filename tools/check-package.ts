import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const temporary = mkdtempSync(join(tmpdir(), 'effect-octokit-consumer-'));
const run = (command: string, args: string[], cwd: string) =>
	execFileSync(command, args, { cwd, stdio: 'inherit' });

try {
	run('bun', ['pm', 'pack', '--destination', temporary], root);
	const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
		name: string;
		version: string;
		exports: Record<string, unknown>;
		dependencies: Record<string, string>;
		peerDependencies: Record<string, string>;
	};
	const packageDirectory = join(temporary, 'node_modules', manifest.name);
	mkdirSync(packageDirectory, { recursive: true });
	run(
		'tar',
		[
			'-xzf',
			join(temporary, `${manifest.name.replace('/', '-').replace('@', '')}-${manifest.version}.tgz`),
			'--strip-components=1',
			'-C',
			packageDirectory,
		],
		temporary,
	);
	const packed = JSON.parse(readFileSync(join(packageDirectory, 'package.json'), 'utf8')) as typeof manifest;
	const link = (name: string) => {
		const target = join(temporary, 'node_modules', name);
		mkdirSync(dirname(target), { recursive: true });
		symlinkSync(join(root, 'node_modules', name), target, 'dir');
	};
	for (const name of Object.keys(packed.peerDependencies)) link(name);
	writeFileSync(join(temporary, 'package.json'), '{"private":true,"type":"module"}');
	writeFileSync(
		join(temporary, 'root.mjs'),
		`
import { Effect } from 'effect';
import { Octokit } from 'octokit';
import { fromOctokit } from '${manifest.name}';
const raw = new Octokit({ request: { fetch: async () => new Response('{"number":42}', { headers: { 'content-type': 'application/json' } }) } });
const result = await Effect.runPromise(fromOctokit(raw).rest.pulls.get({ owner: 'a', repo: 'b', pull_number: 42 }));
if (result.status !== 200 || result.data.number !== 42) throw new Error('Unexpected response');
`,
	);
	run('node', ['root.mjs'], temporary);
	for (const name of Object.keys(packed.dependencies)) if (!(name in packed.peerDependencies)) link(name);
	link('@types/node');
	const imports = Object.keys(packed.exports).map((entry, index) => {
		const name = manifest.name + (entry === '.' ? '' : entry.slice(1));
		const attributes = entry.endsWith('.json') ? " with { type: 'json' }" : '';
		return `import * as entry${index} from '${name}'${attributes};`;
	});
	writeFileSync(
		join(temporary, 'consumer.ts'),
		`${imports.join('\n')}
import { Effect } from 'effect';
import { Octokit } from 'octokit';
import { fromOctokit } from '${manifest.name}';
const result: Effect.Effect<number, unknown> = Effect.map(fromOctokit(new Octokit()).rest.pulls.get({ owner: 'a', repo: 'b', pull_number: 1 }), (response) => response.data.number);
void [result, ${imports.map((_, index) => `entry${index}`).join(', ')}];
`,
	);
	writeFileSync(
		join(temporary, 'tsconfig.json'),
		JSON.stringify({
			compilerOptions: {
				target: 'ES2022',
				module: 'NodeNext',
				moduleResolution: 'NodeNext',
				strict: true,
				noEmit: true,
				skipLibCheck: false,
				types: ['node'],
			},
			include: ['consumer.ts'],
		}),
	);
	run('node', [join(root, 'node_modules/typescript/bin/tsc'), '-p', 'tsconfig.json'], temporary);
	writeFileSync(join(temporary, 'imports.mjs'), imports.join('\n'));
	run('node', ['imports.mjs'], temporary);
	console.log(`Packed consumer verified ${imports.length} exports and root request`);
} finally {
	rmSync(temporary, { recursive: true, force: true });
}
