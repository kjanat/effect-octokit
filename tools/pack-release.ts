import { join, resolve } from 'node:path';
import { Effect, FileSystem } from 'effect';
import { runCommand, runMain } from './runtime.ts';

runMain(
	Effect.gen(function* () {
		const [output, ...extra] = process.argv.slice(2);
		if (!output || extra.length)
			return yield* Effect.fail(new Error('Usage: bun tools/pack-release.ts <output.tgz>'));
		const fs = yield* FileSystem.FileSystem;
		const staging = yield* fs.makeTempDirectoryScoped();
		const tarball = join(staging, 'bun.tgz');
		yield* runCommand('bun', ['pm', 'pack', '--filename', tarball, '--quiet'], {
			cwd: resolve(import.meta.dirname, '..'),
		});
		yield* runCommand('tar', ['-xzf', tarball, '-C', staging]);
		const filename = yield* runCommand(
			'npm',
			['pack', '--workspaces=false', '--ignore-scripts', '--silent', '--pack-destination', staging],
			{ cwd: join(staging, 'package') },
		);
		yield* fs.copyFile(join(staging, filename.trim()), resolve(output));
	}),
);
