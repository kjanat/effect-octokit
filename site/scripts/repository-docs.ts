import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as BunFileSystem from '@effect/platform-bun/BunFileSystem';
import type { AstroIntegration } from 'astro';
import type { PlatformError } from 'effect';
import { Effect, FileSystem } from 'effect';
import { routes as restOperations } from '../../src/generated/routes.ts';
import { restIndex } from './rest-index.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const output = join(root, 'site/src/content/docs');
const sources = ['docs', 'src', 'test', 'tools'];
const sourceUrl = 'https://github.com/kjanat/effect-octokit/blob/master/';

const markdownFiles = Effect.fnUntraced(function* (
	directory: string,
): Effect.fn.Return<string[], PlatformError.PlatformError, FileSystem.FileSystem> {
	const fs = yield* FileSystem.FileSystem;
	const files = [];
	for (const entry of yield* fs.readDirectoryEntries(join(root, directory))) {
		if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
		const path = posix.join(directory, entry.name);
		if (entry.type === 'Directory') files.push(...(yield* markdownFiles(path)));
		else if (entry.name.endsWith('.md')) files.push(path);
	}
	return files;
});

function route(file: string) {
	return file
		.replace(/^src\//, 'architecture/')
		.replace(/^docs\//, 'guide/')
		.replace(/\/README\.md$|\.md$/, '')
		.toLowerCase();
}

const syncDocs = Effect.fn('docs.sync')(function* (base: string) {
	const fs = yield* FileSystem.FileSystem;
	const files = (yield* Effect.forEach(sources, markdownFiles, { concurrency: 4 })).flat();
	const routes = new Map(files.map((file) => [file, route(file)]));
	if (new Set(routes.values()).size !== routes.size) {
		return yield* Effect.fail(Error('Duplicate documentation route'));
	}
	const keep = new Set();
	const reference = restIndex(restOperations, base);
	const writePage = Effect.fnUntraced(function* (slug: string, title: string, body: string) {
		const dest = join(output, `${slug}.md`);
		const content = `---\ntitle: ${JSON.stringify(title)}\n---\n\n${body}`;
		keep.add(dest);
		if (!(yield* fs.exists(dest)) || (yield* fs.readFileString(dest)) !== content) {
			yield* fs.makeDirectory(dirname(dest), { recursive: true });
			yield* fs.writeFileString(dest, content);
		}
	});
	for (const [slug, body] of reference.pages) {
		yield* writePage(slug, `REST operations for ${posix.basename(slug)}`, body);
	}
	for (const [file, slug] of routes) {
		const raw = yield* fs.readFileString(join(root, file));
		const [, title, body] = /^# ([^\n]+)\n+([\s\S]*)$/.exec(raw) ?? [];
		if (!title) return yield* Effect.fail(Error(`Missing page title: ${file}`));
		const linked = body
			.split(/(^```[^\n]*\n[\s\S]*?^```[^\n]*$)/gm)
			.map((part, index) =>
				index % 2
					? part
					: part.replace(/\]\(([^\s)]+)\)/g, (original, href) => {
							if (/^(?:[a-z]+:|#|\/)/i.test(href)) return original;
							const [path, anchor] = href.split('#');
							const target = posix.normalize(posix.join(posix.dirname(file), path));
							const page = routes.get(target);
							const url = page ? `${base + page}/` : target === 'README.md' ? base : sourceUrl + target;
							return `](${url}${anchor ? `#${anchor}` : ''})`;
						}),
			)
			.join('');
		yield* writePage(
			slug,
			title,
			slug === 'guide/upstream/rest' ? `${linked}\n${reference.contents}` : linked,
		);
	}
	for (const file of yield* markdownFiles('site/src/content/docs')) {
		const path = join(root, file);
		if (!keep.has(path)) yield* fs.remove(path);
	}
});

export function repositoryDocs(base: string): AstroIntegration {
	const sync = () => Effect.runPromise(syncDocs(base).pipe(Effect.provide(BunFileSystem.layer)));
	return {
		name: 'repository-docs',
		hooks: {
			'astro:config:setup': sync,
			'astro:server:setup': ({ server }) => {
				const roots = sources.map((dir) => `${join(root, dir)}/`);
				server.watcher.add(roots);
				let pending = Promise.resolve();
				server.watcher.on('all', (_event, path) => {
					if (
						path.endsWith('.md') &&
						roots.some((dir) => path.startsWith(dir)) &&
						!path.includes('/node_modules/')
					) {
						pending = pending.then(sync).catch((error) => server.config.logger.error(String(error)));
					}
				});
			},
		},
	};
}
