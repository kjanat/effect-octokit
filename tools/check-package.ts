import { dirname, join, resolve } from 'node:path';
import { Console, Effect, FileSystem, Schema } from 'effect';
import { runCommand, runMain, ToolValidationError } from './runtime.ts';

const root = resolve(import.meta.dirname, '..');
const optionalPeer = Schema.Struct({ optional: Schema.Literal(true) });
const decodeManifest = Schema.decodeUnknownEffect(
	Schema.fromJsonString(
		Schema.Struct({
			name: Schema.String,
			version: Schema.String,
			exports: Schema.Record(Schema.String, Schema.Unknown),
			dependencies: Schema.Record(Schema.String, Schema.String),
			peerDependenciesMeta: Schema.Struct({ graphql: optionalPeer }),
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
		if (
			!packed.dependencies.micro509 ||
			packed.peerDependencies.micro509 ||
			packed.optionalDependencies?.micro509
		)
			return yield* new ToolValidationError({ message: 'Expected micro509 as a runtime dependency' });
		if (packed.dependencies.ply || packed.peerDependencies.ply || packed.optionalDependencies?.ply)
			return yield* new ToolValidationError({ message: 'The Git push transport must be bundled' });
		const optionalPeers = Object.keys(packed.peerDependenciesMeta);
		for (const name of optionalPeers) {
			if (!packed.peerDependencies[name] || packed.dependencies[name] || packed.optionalDependencies?.[name])
				return yield* new ToolValidationError({ message: `Expected ${name} as an optional peer only` });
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
			// Includes scoped cancellation and reader cleanup for injected fetch.
			['client', '{ GitHub, GitHubError, makeGitHub, safeDiagnostic }', 13_800],
			['root', '*', 90_000],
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
					if (name !== 'root' && input.includes('git-transport-') && output.inputs[input].bytesInOutput)
						return yield* new ToolValidationError({
							message: `Packed ${name} bundle includes the Git transport`,
						});
					if (/(?:^|\/)node_modules\/(?:octokit|bottleneck|graphql|micro509|@octokit\/[^/]+)\//.test(input))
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
		const consumers = ['native.ts', 'reads.ts', 'jose.ts', 'installation.ts'];
		for (const file of consumers)
			yield* fs.copyFile(join(root, 'test/consumer', file), join(temporary, file));
		yield* fs.writeFileString(join(temporary, 'imports.ts'), imports.join('\n'));
		const exampleFiles: string[] = [];
		for (const [directory, pattern] of [
			[packageDirectory, 'README.md'],
			[root, 'docs/**/*.md'],
		] as const) {
			const before = exampleFiles.length;
			for (const path of yield* fs.glob(pattern, { root: directory })) {
				const markdown = yield* fs.readFileString(join(directory, path));
				const examples = markdown.matchAll(/^```(?:ts|typescript)\r?\n([\s\S]*?)\r?\n```\r?$/gm);
				for (const example of examples) {
					const name = `example-${exampleFiles.length + 1}-${path.replaceAll(/[\\/]/g, '-')}.ts`;
					exampleFiles.push(name);
					yield* fs.writeFileString(join(temporary, name), example[1]);
				}
			}
			if (exampleFiles.length === before)
				return yield* new ToolValidationError({ message: `Expected TypeScript examples in ${pattern}` });
		}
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
			JSON.stringify({ compilerOptions, include: [...consumers, 'imports.ts', 'example-*.ts'] }),
		);
		yield* runCommand(process.execPath, ['run', 'tsrs', '-p', join(temporary, 'tsconfig.json')], {
			cwd: root,
		});
		yield* runCommand('node', ['native.ts'], { cwd: temporary });
		yield* runCommand('node', ['reads.ts', 'with-graphql'], { cwd: temporary });
		yield* runCommand('node', ['jose.ts'], { cwd: temporary });
		yield* runCommand('node', ['installation.ts'], { cwd: temporary });
		yield* runCommand('node', ['imports.ts'], { cwd: temporary });
		yield* Console.log(
			`Packed consumer verified ${imports.length} exports and ${exampleFiles.length} README and guide examples`,
		);
		const minimumEffect = /^\^(\d+\.\d+\.\d+)$/.exec(packed.peerDependencies.effect)?.[1];
		if (!minimumEffect)
			return yield* new ToolValidationError({ message: 'Expected a caret range for the Effect peer' });
		const installed = yield* fs.makeTempDirectoryScoped({ prefix: 'github-sdk-install-' });
		yield* fs.writeFileString(join(installed, 'package.json'), '{"private":true,"type":"module"}');
		yield* runCommand(
			'npm',
			[
				'install',
				'--ignore-scripts',
				'--no-audit',
				'--no-fund',
				tarball,
				`effect@${minimumEffect}`,
				`@types/node@${packed.devDependencies?.['@types/node']}`,
			],
			{ cwd: installed },
		);
		const lockfile = yield* fs.readFileString(join(installed, 'package-lock.json'));
		if (/node_modules\/(?:octokit"|@octokit\/)/.test(lockfile))
			return yield* new ToolValidationError({ message: 'npm installed an Octokit dependency' });
		for (const name of optionalPeers) {
			if (lockfile.includes(`node_modules/${name}"`))
				return yield* new ToolValidationError({ message: `npm installed the optional ${name} peer` });
		}
		for (const name of [...consumers, 'imports.ts', 'tsconfig.json', ...exampleFiles])
			yield* fs.copyFile(join(temporary, name), join(installed, name));
		yield* runCommand(process.execPath, ['run', 'tsrs', '-p', join(installed, 'tsconfig.json')], {
			cwd: root,
		});
		yield* runCommand('node', ['native.ts'], { cwd: installed });
		yield* runCommand('node', ['reads.ts', 'without-graphql'], { cwd: installed });
		yield* runCommand('node', ['jose.ts'], { cwd: installed });
		yield* runCommand('node', ['installation.ts'], { cwd: installed });
		const bundle = yield* Effect.promise(() =>
			Bun.build({
				entrypoints: ['reads', 'actions', 'app', 'oauth', 'oidc', 'etag', 'webhooks'].map((name) =>
					join(installed, 'node_modules', packed.name, 'dist', `${name}.mjs`),
				),
				target: 'browser',
				external: ['effect', 'effect/*'],
			}),
		);
		if (!bundle.success) return yield* Effect.fail(new AggregateError(bundle.logs, 'clean install bundle'));
		yield* runCommand('node', ['imports.ts'], { cwd: installed });
		yield* Console.log(`Verified clean npm install, declarations and runtime with Effect ${minimumEffect}`);
	}),
);
