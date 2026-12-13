import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { Console, Effect, FileSystem } from 'effect';
import manifest from '../package.json' with { type: 'json' };
import { runCommand, runMain } from './runtime.ts';

const entries = {
	root: "export * from '@kjanat/effect-octokit';",
	types:
		"import type {Endpoints} from '@kjanat/effect-octokit/types'; export type User = Endpoints['GET /user']['response']['data'];",
	effect: "import {Effect} from 'effect'; export const run = () => Effect.runPromise(Effect.succeed(1));",
	standalone:
		"import {request} from '@kjanat/effect-octokit/standalone';import {Effect} from 'effect';export const run = () => Effect.runPromise(request('GET /user'));",
	client:
		"import {GitHub} from '@kjanat/effect-octokit';import {Effect} from 'effect';export const run = () => Effect.runPromise(Effect.gen(function*(){const api=yield* GitHub;return yield* api.request('GET /user')}).pipe(Effect.provide(GitHub.layer())));",
	octokit:
		"import {Octokit} from 'octokit'; export const run = () => new Octokit().rest.users.getAuthenticated();",
	diagnostic: "export {safeDiagnostic} from '@kjanat/effect-octokit';",
	sign: "export {sign} from '@kjanat/effect-octokit/webhooks';",
};
runMain(
	Effect.gen(function* () {
		const fs = yield* FileSystem.FileSystem;
		const directory = yield* fs.makeTempDirectoryScoped({
			directory: resolve(import.meta.dirname, '..'),
			prefix: '.bundle-measure-',
		});
		yield* Console.log('entry\teffect\tminified bytes\tgzip -9 bytes');
		for (const [name, source] of Object.entries(entries)) {
			const entry = join(directory, `${name}.ts`);
			yield* fs.writeFileString(entry, source);
			for (const external of [[], ['effect', 'effect/*']]) {
				const result = yield* Effect.promise(() =>
					Bun.build({ entrypoints: [entry], minify: true, format: 'esm', target: 'browser', external }),
				);
				if (!result.success) return yield* Effect.fail(new AggregateError(result.logs, name));
				const output = yield* Effect.promise(() => result.outputs[0].arrayBuffer());
				yield* Console.log(
					[
						name,
						external.length ? 'external' : 'bundled',
						output.byteLength,
						gzipSync(Buffer.from(output), { level: 9 }).byteLength,
					].join('\t'),
				);
			}
		}
		const root = resolve(import.meta.dirname, '..');
		const isolated = yield* fs.makeTempDirectoryScoped();
		yield* fs.copy(join(root, 'dist'), join(isolated, 'dist'));
		yield* fs.symlink(join(root, 'node_modules'), join(isolated, 'node_modules'));
		yield* fs.writeFileString(join(isolated, 'entry.ts'), entries.diagnostic);
		for (const sideEffects of [undefined, false]) {
			yield* fs.writeFileString(join(isolated, 'package.json'), JSON.stringify({ ...manifest, sideEffects }));
			yield* runCommand(
				process.execPath,
				['build', 'entry.ts', '--target', 'browser', '--minify', '--outfile=out.mjs'],
				{ cwd: isolated },
			);
			const output = yield* fs.readFile(join(isolated, 'out.mjs'));
			yield* Console.log(
				'isolated diagnostic, sideEffects =',
				sideEffects,
				output.length,
				gzipSync(output, { level: 9 }).length,
			);
		}
	}),
);
