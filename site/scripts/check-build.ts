import { globSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse, type DefaultTreeAdapterTypes } from 'parse5';
const dist = resolve(import.meta.dirname, '../dist');
const base = (process.env.DOCS_BASE || '/').replace(/\/?$/, '/');
const origin = 'https://local.invalid';
const isFile = (path: string) => statSync(path, { throwIfNoEntry: false })?.isFile();
for (const file of ['index.html', 'pagefind/pagefind.js'])
	if (!isFile(join(dist, file))) throw Error(`Missing ${file}`);
const errors = new Set<string>();
function visit(node: DefaultTreeAdapterTypes.Node, page: string) {
	if ('attrs' in node)
		for (const { name, value } of node.attrs) {
			if (!['href', 'src'].includes(name) || !value || value.startsWith('#')) continue;
			const url = new URL(value, origin + base + page);
			if (url.origin !== origin) continue;
			const path = decodeURIComponent(url.pathname);
			const file = join(dist, path.slice(base.length));
			if (!path.startsWith(base) || (!isFile(file) && !isFile(join(file, 'index.html'))))
				errors.add(`${page} → ${path}`);
		}
	if ('childNodes' in node) for (const child of node.childNodes) visit(child, page);
}
const pages = globSync('**/*.html', { cwd: dist });
for (const page of pages) visit(parse(readFileSync(join(dist, page), 'utf8')), page);
if (errors.size) throw Error([...errors].join('\n'));
console.log(`Verified internal links and assets on ${pages.length} pages at ${base}`);
