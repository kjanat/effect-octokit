import type { AstroIntegration } from 'astro';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const output = join(root, 'site/src/content/docs');
const sources = ['docs', 'src', 'test', 'tools'];
const sourceUrl = 'https://github.com/kjanat/effect-octokit/blob/master/';

async function markdownFiles(directory: string): Promise<string[]> {
	const files = [];
	for (const entry of await readdir(join(root, directory), { withFileTypes: true })) {
		if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
		const path = posix.join(directory, entry.name);
		if (entry.isDirectory()) files.push(...(await markdownFiles(path)));
		else if (entry.name.endsWith('.md')) files.push(path);
	}
	return files;
}

function route(file: string) {
	return file
		.replace(/^src\//, 'architecture/')
		.replace(/^docs\//, 'guide/')
		.replace(/\/README\.md$|\.md$/, '')
		.toLowerCase();
}

export async function syncDocs(base: string) {
	const files = (await Promise.all(sources.map(markdownFiles))).flat();
	const routes = new Map(files.map((file) => [file, route(file)]));
	if (new Set(routes.values()).size !== routes.size) throw Error('Duplicate documentation route');
	const keep = new Set();
	for (const [file, slug] of routes) {
		const raw = await readFile(join(root, file), 'utf8');
		const [, title, body] = /^# ([^\n]+)\n+([\s\S]*)$/.exec(raw) ?? [];
		if (!title) throw Error(`Missing page title: ${file}`);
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
		const dest = join(output, `${slug}.md`);
		const note = /^(?:src|test)\//.test(file)
			? `> **Adapter design.** This page specifies the unpublished adapter. [Run a request with Octokit and Effect](${base}guide/start/).\n\n`
			: '';
		const content = `---\ntitle: ${JSON.stringify(title)}\n---\n\n${note}${linked}`;
		keep.add(dest);
		if ((await readFile(dest, 'utf8').catch(() => null)) !== content) {
			await mkdir(dirname(dest), { recursive: true });
			await writeFile(dest, content);
		}
	}
	for (const file of await markdownFiles('site/src/content/docs')) {
		const path = join(root, file);
		if (!keep.has(path)) await rm(path);
	}
}

export function repositoryDocs(base: string): AstroIntegration {
	return {
		name: 'repository-docs',
		hooks: {
			'astro:config:setup': () => syncDocs(base),
			'astro:server:setup': ({ server }) => {
				const roots = sources.map((dir) => `${join(root, dir)}/`);
				server.watcher.add(roots.map((dir) => `${dir}**/*.md`));
				let pending = Promise.resolve();
				server.watcher.on('all', (_event, path) => {
					if (
						path.endsWith('.md') &&
						roots.some((dir) => path.startsWith(dir)) &&
						!path.includes('/node_modules/')
					) {
						pending = pending
							.then(() => syncDocs(base))
							.catch((error) => server.config.logger.error(String(error)));
					}
				});
			},
		},
	};
}
