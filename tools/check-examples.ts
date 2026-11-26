import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Compile the exact blocks readers copy. Resolve imports from the locked research installation.
const root = join(import.meta.dirname, '..');
const temp = mkdtempSync(join(import.meta.dirname, '.examples-'));
try {
	const files = ['start', 'pagination', 'failures'];
	for (const slug of files) {
		const md = readFileSync(join(root, 'docs', `${slug}.md`), 'utf8');
		const blocks = Array.from(md.matchAll(/^```ts\n([\s\S]*?)\n```$/gm));
		assert.equal(blocks.length, 1, slug);
		writeFileSync(join(temp, `${slug}.ts`), blocks[0][1]);
	}
	writeFileSync(
		join(temp, 'tsconfig.json'),
		JSON.stringify({ extends: '../../tsconfig.json', include: ['./*.ts'] }),
	);
	execFileSync(process.execPath, ['check', '--project', temp], { cwd: root, stdio: 'inherit' });
	for (const [slug, status, expected] of [
		['start', '200', 'octokit/octokit.js'],
		['pagination', '200', 'page-2-item-5'],
		['failures', '404', 'null'],
		['failures', '200', 'octokit/octokit.js'],
	]) {
		const result = execFileSync(
			process.execPath,
			['--preload', join(import.meta.dirname, 'fixtures/github.ts'), join(temp, `${slug}.ts`)],
			{
				env: { ...process.env, GITHUB_TOKEN: '', EXAMPLE_STATUS: status },
				encoding: 'utf8',
			},
		);
		assert.ok(result.includes(expected), `${slug} output: ${result}`);
	}
	console.log('Verified all three guide examples against local GitHub responses');
} finally {
	rmSync(temp, { recursive: true, force: true });
}
