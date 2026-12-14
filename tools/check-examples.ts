import { join } from 'node:path';
import { Console, Effect, FileSystem } from 'effect';
import { runCommand, runMain } from './runtime.ts';

// Compile the exact blocks readers copy. Resolve imports from the local SDK.
const root = join(import.meta.dirname, '..');
runMain(
	Effect.gen(function* () {
		const fs = yield* FileSystem.FileSystem;
		const temp = yield* fs.makeTempDirectoryScoped({ directory: import.meta.dirname, prefix: '.examples-' });
		const files = ['start', 'pagination', 'failures'];
		for (const slug of files) {
			const md = yield* fs.readFileString(join(root, 'docs', `${slug}.md`));
			const blocks = Array.from(md.matchAll(/^```ts\n([\s\S]*?)\n```$/gm));
			if (blocks.length !== 1) {
				return yield* Effect.fail(Error(`Expected one TypeScript example in ${slug}.md`));
			}
			yield* fs.writeFileString(join(temp, `${slug}.ts`), blocks[0][1]);
		}
		yield* fs.writeFileString(
			join(temp, 'tsconfig.json'),
			JSON.stringify({
				extends: '../../tsconfig.json',
				compilerOptions: {
					paths: {
						'@kjanat/effect-octokit': ['../../src/index.ts'],
						'@kjanat/effect-octokit/transport': ['../../src/transport.ts'],
					},
				},
				include: ['./*.ts'],
			}),
		);
		yield* runCommand(process.execPath, ['run', 'tsrs', '--project', temp], { cwd: root });
		for (const [slug, status, expected] of [
			['start', '200', 'Effect-TS/effect'],
			['pagination', '200', 'page-2-item-5'],
			['failures', '404', 'null'],
			['failures', '200', 'Effect-TS/effect'],
		]) {
			const result = yield* runCommand(
				process.execPath,
				['--preload', join(import.meta.dirname, 'fixtures/github.ts'), join(temp, `${slug}.ts`)],
				{
					env: { GITHUB_TOKEN: '', EXAMPLE_STATUS: status },
				},
			);
			if (!result.includes(expected)) {
				return yield* Effect.fail(Error(`${slug} expected ${expected}, got ${result}`));
			}
		}
		yield* Console.log('Verified all three guide examples against local GitHub responses');
	}),
);
