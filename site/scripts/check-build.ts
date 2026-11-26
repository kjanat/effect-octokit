import { join, resolve } from 'node:path';
import * as BunFileSystem from '@effect/platform-bun/BunFileSystem';
import * as BunRuntime from '@effect/platform-bun/BunRuntime';
import { Console, Effect, FileSystem } from 'effect';
import type { DefaultTreeAdapterTypes } from 'parse5';
import { parse } from 'parse5';

const dist = resolve(import.meta.dirname, '../dist');
const base = (process.env.DOCS_BASE || '/').replace(/\/?$/, '/');
const origin = 'https://local.invalid';
const checkBuild = Effect.gen(function* () {
	const fs = yield* FileSystem.FileSystem;
	const isFile = Effect.fnUntraced(function* (path: string) {
		return (yield* fs.exists(path)) && (yield* fs.stat(path)).type === 'File';
	});
	for (const file of ['index.html', 'pagefind/pagefind.js']) {
		if (!(yield* isFile(join(dist, file)))) return yield* Effect.fail(Error(`Missing ${file}`));
	}
	const targets = new Map<string, Set<string>>();
	function visit(node: DefaultTreeAdapterTypes.Node, page: string) {
		if ('attrs' in node) {
			for (const { name, value } of node.attrs) {
				if (!['href', 'src'].includes(name) || !value || value.startsWith('#')) continue;
				const url = new URL(value, origin + base + page);
				if (url.origin !== origin) continue;
				const path = decodeURIComponent(url.pathname);
				const pages = targets.get(path);
				if (pages) pages.add(page);
				else targets.set(path, new Set([page]));
			}
		}
		if ('childNodes' in node) {
			for (const child of node.childNodes) visit(child, page);
		}
	}
	const pages = yield* fs.glob('**/*.html', { root: dist });
	for (const page of pages) visit(parse(yield* fs.readFileString(join(dist, page))), page);
	const errors: string[] = [];
	for (const [path, refs] of targets) {
		const file = join(dist, path.slice(base.length));
		if (!path.startsWith(base) || (!(yield* isFile(file)) && !(yield* isFile(join(file, 'index.html'))))) {
			for (const page of refs) errors.push(`${page} → ${path}`);
		}
	}
	if (errors.length) return yield* Effect.fail(Error(errors.join('\n')));
	yield* Console.log(`Verified internal links and assets on ${pages.length} pages at ${base}`);
});
BunRuntime.runMain(Effect.provide(checkBuild, BunFileSystem.layer));
