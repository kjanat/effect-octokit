import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
const root = resolve(import.meta.dirname, '..');
const paths = execFileSync(
	'git',
	['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', '*.md'],
	{ cwd: root, encoding: 'utf8' },
)
	.split('\0')
	.filter(Boolean);
const broken: string[] = [];
for (const name of paths) {
	const file = resolve(root, name);
	if (!existsSync(file)) continue;
	let fence: string | undefined;
	for (const [index, line] of readFileSync(file, 'utf8').split('\n').entries()) {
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
			if (!existsSync(resolve(dirname(file), decodeURIComponent(path))))
				broken.push(`${name}:${index + 1}: ${path}`);
		}
	}
}
if (broken.length) throw Error(broken.join('\n'));
console.log('Local Markdown file links resolve');
