import { expect, test } from 'bun:test';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateRestDomains } from '../../tools/generate-rest-domains.ts';

test('regeneration retires a component chunk after its domain membership changes', async () => {
	const directory = await mkdtemp(join(tmpdir(), 'rest-domains-'));
	const routes = Object.fromEntries(
		['actions', 'checks', 'git', 'pulls', 'repos', 'other'].map((domain) => [`${domain}/get`, domain]),
	);
	const generate = (domain: string) =>
		generateRestDomains(
			directory,
			'',
			routes,
			Object.fromEntries(
				Object.values(routes).map((name) => [
					name,
					{ parameters: {}, response: name === domain ? { $ref: 'Item' } : {} },
				]),
			),
			{ Item: { type: 'string' } },
			{},
		);
	try {
		await generate('git');
		expect(await readdir(directory)).toContain('components-git.json');
		const preserved = [
			'notes.json',
			'components-repos-repos.json',
			'components-repos-actions.json',
			'components-unknown.json',
		];
		for (const name of preserved) await writeFile(join(directory, name), '{}');
		await generate('repos');
		const files = await readdir(directory);
		expect(files).not.toContain('components-git.json');
		expect(files).toContain('components-repos.json');
		for (const name of preserved) expect(files).toContain(name);
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
});
