import { dirname, join, resolve } from 'node:path';
import { Console, Effect, FileSystem, Schema } from 'effect';
import { runCommand, runMain, ToolValidationError } from './runtime.ts';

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
			return yield* new ToolValidationError({ message: 'Usage: bun tools/check-package.ts [artifact.tgz]' });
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
					return yield* new ToolValidationError({
						message: `Unresolved ${section} range for ${name}: ${range}`,
					});
				}
			}
		}
		const packageDirectory = join(temporary, 'node_modules', packed.name);
		yield* fs.makeDirectory(dirname(packageDirectory), { recursive: true });
		yield* fs.rename(unpacked, packageDirectory);
		const link = Effect.fnUntraced(function* (name: string, directory = temporary) {
			const target = join(directory, 'node_modules', name);
			yield* fs.makeDirectory(dirname(target), { recursive: true });
			yield* fs.symlink(join(root, 'node_modules', name), target);
		});
		for (const name of Object.keys(packed.peerDependencies)) yield* link(name);
		yield* fs.writeFileString(join(temporary, 'package.json'), '{"private":true,"type":"module"}');
		for (const name of Object.keys(packed.dependencies)) {
			if (!(name in packed.peerDependencies)) yield* link(name, packageDirectory);
		}
		yield* link('@types/node');
		for (const [name, exports, budget] of [
			['root', '*', 40_000],
			['diagnostic', '{ safeDiagnostic }', 1_000],
		] as const) {
			const entry = join(temporary, `${name}.ts`);
			yield* fs.writeFileString(entry, `export ${exports} from '${packed.name}';`);
			const bundle = yield* Effect.promise(() =>
				Bun.build({
					entrypoints: [entry],
					target: 'browser',
					minify: true,
					external: ['effect', 'effect/*'],
					metafile: true,
				}),
			);
			if (!bundle.success || !bundle.metafile)
				return yield* Effect.fail(new AggregateError(bundle.logs, name));
			const bytes = bundle.outputs.reduce((sum, output) => sum + output.size, 0);
			for (const output of Object.values(bundle.metafile.outputs)) {
				for (const input of Object.keys(output.inputs)) {
					if (
						/(?:^|\/)node_modules\/(?:octokit|bottleneck|@octokit\/(?:plugin-[^/]+|app|oauth-app|webhooks|rest))\//.test(
							input,
						)
					)
						return yield* new ToolValidationError({ message: `Packed ${name} bundle includes ${input}` });
				}
			}
			if (!bytes || bytes > budget)
				return yield* new ToolValidationError({
					message: `Packed ${name} bundle is ${bytes} bytes, expected 1 to ${budget}`,
				});
			yield* Console.log(`Packed ${name} bundle: ${bytes} minified bytes with Effect external`);
		}
		const imports = Object.keys(packed.exports).map((entry, index) => {
			const name = packed.name + (entry === '.' ? '' : entry.slice(1));
			const attributes = entry.endsWith('.json') ? " with { type: 'json' }" : '';
			return `import * as entry${index} from '${name}'${attributes};`;
		});
		yield* fs.copyFile(join(root, 'test/consumer/native.ts'), join(temporary, 'consumer.ts'));
		yield* fs.writeFileString(join(temporary, 'imports.ts'), imports.join('\n'));
		const guide = yield* fs.readFileString(join(root, 'docs/native-workflows.md'));
		let exampleCount = 0;
		for (const block of guide.matchAll(/^```ts\n([\s\S]*?)\n```$/gm)) {
			yield* fs.writeFileString(join(temporary, `example-${++exampleCount}.ts`), block[1]);
		}
		if (!exampleCount)
			return yield* new ToolValidationError({ message: 'Expected TypeScript workflow examples' });
		const compilerOptions = {
			target: 'ES2022',
			module: 'NodeNext',
			moduleResolution: 'NodeNext',
			strict: true,
			noEmit: true,
			skipLibCheck: false,
			types: ['node'],
		};
		yield* fs.writeFileString(
			join(temporary, 'tsconfig.json'),
			JSON.stringify({ compilerOptions, include: ['consumer.ts', 'imports.ts', 'example-*.ts'] }),
		);
		yield* runCommand(process.execPath, ['run', 'tsrs', '-p', join(temporary, 'tsconfig.json')], {
			cwd: root,
		});
		yield* runCommand('node', ['consumer.ts'], { cwd: temporary });
		yield* runCommand('node', ['imports.ts'], { cwd: temporary });
		yield* Console.log(`Packed consumer verified ${imports.length} exports and native workflows`);
		const mixed = yield* fs.makeTempDirectoryScoped({ prefix: 'effect-octokit-mixed-webhooks-' });
		const fixture = join(root, 'test/consumer/mixed-webhooks');
		yield* fs.copyFile(join(fixture, 'package.json'), join(mixed, 'package.json'));
		yield* runCommand(
			'npm',
			[
				'install',
				'--ignore-scripts',
				'--no-audit',
				'--no-fund',
				tarball,
				`effect@${packed.peerDependencies.effect}`,
				`@types/node@${packed.devDependencies?.['@types/node']}`,
			],
			{ cwd: mixed },
		);
		yield* fs.copyFile(join(fixture, 'consumer.ts'), join(mixed, 'consumer.ts'));
		yield* fs.writeFileString(
			join(mixed, 'tsconfig.json'),
			JSON.stringify({ compilerOptions, include: ['consumer.ts'] }),
		);
		yield* runCommand(process.execPath, ['run', 'tsrs', '-p', join(mixed, 'tsconfig.json')], { cwd: root });
		yield* runCommand('node', ['consumer.ts'], { cwd: mixed });
		yield* Console.log('Packed npm consumer verified mixed Octokit Webhooks versions');
	}),
);
