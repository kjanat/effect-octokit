import { dirname, join, resolve } from 'node:path';
import { Console, Effect, FileSystem, Schema } from 'effect';
import { runCommand, runMain } from './runtime.ts';

const root = resolve(import.meta.dirname, '..');
const decodeManifest = Schema.decodeUnknownEffect(
	Schema.fromJsonString(
		Schema.Struct({
			name: Schema.String,
			version: Schema.String,
			exports: Schema.Record(Schema.String, Schema.Unknown),
			dependencies: Schema.Record(Schema.String, Schema.String),
			peerDependencies: Schema.Record(Schema.String, Schema.String),
			devDependencies: Schema.optional(Schema.Record(Schema.String, Schema.String)),
			optionalDependencies: Schema.optional(Schema.Record(Schema.String, Schema.String)),
		}),
	),
);

runMain(
	Effect.gen(function* () {
		const fs = yield* FileSystem.FileSystem;
		const temporary = yield* fs.makeTempDirectoryScoped({ prefix: 'effect-octokit-consumer-' });
		const args = process.argv.slice(2);
		if (args.length > 1) {
			return yield* Effect.fail(new Error('Usage: bun tools/check-package.ts [artifact.tgz]'));
		}
		let tarball = args[0] === undefined ? undefined : resolve(args[0]);
		if (tarball === undefined) {
			yield* runCommand('bun', ['pm', 'pack', '--destination', temporary], { cwd: root });
			const manifest = yield* fs
				.readFileString(join(root, 'package.json'))
				.pipe(Effect.flatMap(decodeManifest));
			tarball = join(
				temporary,
				`${manifest.name.replace('/', '-').replace('@', '')}-${manifest.version}.tgz`,
			);
		}
		const unpacked = join(temporary, 'unpacked');
		yield* fs.makeDirectory(unpacked, { recursive: true });
		yield* runCommand('tar', ['-xzf', tarball, '--strip-components=1', '-C', unpacked], { cwd: temporary });
		const packed = yield* fs
			.readFileString(join(unpacked, 'package.json'))
			.pipe(Effect.flatMap(decodeManifest));
		for (const section of [
			'dependencies',
			'devDependencies',
			'peerDependencies',
			'optionalDependencies',
		] as const) {
			for (const [name, range] of Object.entries(packed[section] ?? {})) {
				if (/^(catalog|workspace):/.test(range.trim())) {
					return yield* Effect.fail(new Error(`Unresolved ${section} range for ${name}: ${range}`));
				}
			}
		}
		const packageDirectory = join(temporary, 'node_modules', packed.name);
		yield* fs.makeDirectory(dirname(packageDirectory), { recursive: true });
		yield* fs.rename(unpacked, packageDirectory);
		const link = Effect.fnUntraced(function* (name: string) {
			const target = join(temporary, 'node_modules', name);
			yield* fs.makeDirectory(dirname(target), { recursive: true });
			yield* fs.symlink(join(root, 'node_modules', name), target);
		});
		for (const name of Object.keys(packed.peerDependencies)) yield* link(name);
		yield* fs.writeFileString(join(temporary, 'package.json'), '{"private":true,"type":"module"}');
		yield* fs.writeFileString(
			join(temporary, 'root.mjs'),
			`
import { Effect } from 'effect';
import { Octokit } from 'octokit';
import { fromOctokit } from '${packed.name}';
const raw = new Octokit({ request: { fetch: async () => new Response('{"number":42}', { headers: { 'content-type': 'application/json' } }) } });
const result = await Effect.runPromise(fromOctokit(raw).rest.pulls.get({ owner: 'a', repo: 'b', pull_number: 42 }));
if (result.status !== 200 || result.data.number !== 42) throw new Error('Unexpected response');
`,
		);
		yield* runCommand('node', ['root.mjs'], { cwd: temporary });
		for (const name of Object.keys(packed.dependencies)) {
			if (!(name in packed.peerDependencies)) yield* link(name);
		}
		yield* link('@types/node');
		const imports = Object.keys(packed.exports).map((entry, index) => {
			const name = packed.name + (entry === '.' ? '' : entry.slice(1));
			const attributes = entry.endsWith('.json') ? " with { type: 'json' }" : '';
			return `import * as entry${index} from '${name}'${attributes};`;
		});
		yield* fs.writeFileString(
			join(temporary, 'consumer.ts'),
			`${imports.join('\n')}
import { Effect } from 'effect';
import { Octokit } from 'octokit';
import { fromOctokit } from '${packed.name}';
const result: Effect.Effect<number, unknown> = Effect.map(fromOctokit(new Octokit()).rest.pulls.get({ owner: 'a', repo: 'b', pull_number: 1 }), (response) => response.data.number);
void [result, ${imports.map((_, index) => `entry${index}`).join(', ')}];
`,
		);
		yield* fs.writeFileString(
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
		yield* runCommand('node', [join(root, 'node_modules/typescript/bin/tsc'), '-p', 'tsconfig.json'], {
			cwd: temporary,
		});
		yield* fs.writeFileString(join(temporary, 'imports.mjs'), imports.join('\n'));
		yield* runCommand('node', ['imports.mjs'], { cwd: temporary });
		yield* Console.log(`Packed consumer verified ${imports.length} exports and root request`);
	}),
);
