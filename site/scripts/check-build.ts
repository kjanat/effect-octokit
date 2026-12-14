import { join, resolve } from 'node:path';
import * as BunFileSystem from '@effect/platform-bun/BunFileSystem';
import * as BunRuntime from '@effect/platform-bun/BunRuntime';
import { Console, Effect, FileSystem } from 'effect';
import type { DefaultTreeAdapterTypes } from 'parse5';
import { parse } from 'parse5';
import { routes } from '../../src/generated/routes.ts';

const dist = resolve(import.meta.dirname, '../dist');
const base = (process.env.DOCS_BASE || '/').replace(/\/?$/, '/');
const origin = 'https://local.invalid';
const checkBuild = Effect.gen(function* () {
	const fs = yield* FileSystem.FileSystem;
	const isFile = Effect.fnUntraced(function* (path: string) {
		return (yield* fs.exists(path)) && (yield* fs.stat(path)).type === 'File';
	});
	for (const file of ['index.html', 'pagefind/pagefind.js', 'pagefind/pagefind-entry.json']) {
		if (!(yield* isFile(join(dist, file)))) return yield* Effect.fail(Error(`Missing ${file}`));
	}
	const targets = new Map<string, Set<string>>();
	const references = new Map<string, string>();
	function cellText(node: DefaultTreeAdapterTypes.Node): string {
		if ('value' in node) return node.value;
		return 'childNodes' in node ? node.childNodes.map(cellText).join('').trim() : '';
	}
	function visit(node: DefaultTreeAdapterTypes.Node, page: string) {
		if ('attrs' in node) {
			if (node.tagName === 'tr' && page.startsWith('guide/upstream/rest/')) {
				const [id, route] = node.childNodes
					.filter((child) => 'tagName' in child && child.tagName === 'td')
					.map(cellText);
				if (id && route) references.set(id, route);
			}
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
	const errors: string[] = [];
	const retiredPages = ['architecture/', 'tools/', 'test/', 'guide/releasing/', 'guide/compatibility/'];
	for (const page of pages) {
		if (retiredPages.some((prefix) => page.startsWith(prefix))) {
			errors.push(`Unexpected page in the public documentation: ${page}`);
		}
		visit(parse(yield* fs.readFileString(join(dist, page))), page);
	}
	const fragments = yield* fs.glob('pagefind/fragment/*.pf_fragment', { root: dist });
	if (fragments.length < pages.filter((page) => page.startsWith('guide/')).length) {
		errors.push('The search index contains fewer entries than the number of guides');
	}
	for (const [id, route] of Object.entries(routes)) {
		if (references.get(id) !== route) errors.push(`Missing REST operation ${id} ${route}`);
	}
	for (const [path, refs] of targets) {
		const file = join(dist, path.slice(base.length));
		if (!path.startsWith(base) || (!(yield* isFile(file)) && !(yield* isFile(join(file, 'index.html'))))) {
			for (const page of refs) errors.push(`${page} → ${path}`);
		}
	}
	if (errors.length) return yield* Effect.fail(Error(errors.join('\n')));
	yield* Console.log(
		`Verified ${Object.keys(routes).length} REST operations, internal links and assets on ${pages.length} pages at ${base}`,
	);
});
BunRuntime.runMain(Effect.provide(checkBuild, BunFileSystem.layer));
