import { expect, test } from 'bun:test';
import { Octokit } from '@octokit/core';
import { Effect } from 'effect';
import { fromOctokit } from '../../src/index.ts';
import { requestUrl } from '../../tools/fixtures/request.ts';

test('requests preserve a GitHub Enterprise Server API base URL', async () => {
	const urls: string[] = [];
	const client = new Octokit({
		baseUrl: 'https://github.example.test/api/v3',
		request: {
			fetch: async (input: RequestInfo | URL) => {
				urls.push(requestUrl(input).href);
				return new Response(JSON.stringify({ full_name: 'example/project' }), {
					headers: { 'content-type': 'application/json', 'x-github-enterprise-version': '3.17.0' },
				});
			},
		},
	});
	const response = await Effect.runPromise(
		fromOctokit(client).request('GET /repos/{owner}/{repo}', { owner: 'example', repo: 'project' }),
	);
	expect(urls).toEqual(['https://github.example.test/api/v3/repos/example/project']);
	expect(response.data.full_name).toBe('example/project');
	expect(response.headers['x-github-enterprise-version']).toBe('3.17.0');
});
