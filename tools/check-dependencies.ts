import { join, resolve } from 'node:path';
import { Console, Effect, FileSystem } from 'effect';
import { runMain, ToolValidationError } from './runtime.ts';

const root = resolve(import.meta.dirname, '..');

runMain(
	Effect.gen(function* () {
		const fs = yield* FileSystem.FileSystem;
		const distribution = join(root, 'dist');
		const files = ['package.json', 'tools/package.json', 'site/package.json', 'bun.lock'];
		for (const file of yield* fs.readDirectory(distribution, { recursive: true })) {
			if (/\.(?:mjs|mts)$/.test(file)) files.push(join('dist', file));
		}
		for (const file of files) {
			const content = yield* fs.readFileString(join(root, file));
			if (/["'](?:npm:)?(?:@octokit\/|octokit["'@/])/.test(content)) {
				return yield* new ToolValidationError({ message: `Unexpected Octokit dependency in ${file}` });
			}
		}
		yield* Console.log(
			'Verified the workspace, lockfile, built modules and declarations are free of Octokit dependencies',
		);
	}),
);
