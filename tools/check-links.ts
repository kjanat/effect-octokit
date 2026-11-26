import { dirname, resolve } from 'node:path';
import { Console, Effect, FileSystem } from 'effect';
import { runCommand, runMain } from './runtime.ts';

const root = resolve(import.meta.dirname, '..');
runMain(
	Effect.gen(function* () {
		const fs = yield* FileSystem.FileSystem;
		const paths = (yield* runCommand(
			'git',
			['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', '*.md'],
			{ cwd: root },
		))
			.split('\0')
			.filter(Boolean);
		const broken: string[] = [];
		for (const name of paths) {
			const file = resolve(root, name);
			if (!(yield* fs.exists(file))) continue;
			let fence: string | undefined;
			for (const [index, line] of (yield* fs.readFileString(file)).split('\n').entries()) {
				const marker = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
				if (marker) {
					if (!fence) fence = marker;
					else if (marker.startsWith(fence)) fence = undefined;
					continue;
				}
				if (fence) continue;
				for (const match of line.matchAll(/\]\((?:<([^>]+)>|([^\s)]+))\)/g)) {
					const path = (match[1] ?? match[2]).split(/[?#]/)[0];
					if (!path || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(path)) continue;
					if (!(yield* fs.exists(resolve(dirname(file), decodeURIComponent(path))))) {
						broken.push(`${name}:${index + 1}: ${path}`);
					}
				}
			}
		}
		if (broken.length) return yield* Effect.fail(Error(broken.join('\n')));
		yield* Console.log('Local Markdown file links resolve');
	}),
);
