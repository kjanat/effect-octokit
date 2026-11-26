import { expect, test } from 'bun:test';
import { Octokit } from 'octokit';
import { bindRest } from '../../src/octokit/rest/index.ts';

test('REST facade preserves the endpoint catalogue and identity', () => {
	const raw = new Octokit();
	const rest = bindRest(raw);
	expect(Object.keys(rest)).toEqual(Object.keys(raw.rest));
	for (const namespace of Object.keys(raw.rest) as Array<keyof typeof raw.rest>) {
		expect(Object.keys(rest[namespace])).toEqual(Object.keys(raw.rest[namespace]));
		expect(rest[namespace]).toBe(rest[namespace]);
	}
	expect(rest.repos.get).toBe(rest.repos.get);
	expect(Reflect.get(rest, 'missing')).toBeUndefined();
	expect(Reflect.get(rest.repos, 'missing')).toBeUndefined();
});
