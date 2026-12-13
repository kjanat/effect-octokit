import assert from 'node:assert/strict';
import { GitHub } from '@kjanat/effect-octokit';
import { operation } from '@kjanat/effect-octokit/rest';
import { Effect, Stream } from 'effect';

const repository = { owner: 'example', repo: 'project' };
let requests = 0;
const layer = GitHub.layerToken('test-token', {
	fetch: async (url, init) => {
		requests++;
		assert.match(new Headers(init.headers).get('authorization') ?? '', /^Bearer test-token$/i);
		assert.ok(init.signal instanceof AbortSignal);
		switch (new URL(url).pathname) {
			case '/repos/example/project':
				return Response.json({ full_name: 'example/project' });
			case '/repos/example/project/issues':
				return Response.json([{ number: 42 }]);
			default:
				throw Error(`Unexpected request to ${url}`);
		}
	},
});

const program = Effect.gen(function* () {
	const github = yield* GitHub;
	const repo = yield* github.request('GET /repos/{owner}/{repo}', repository);
	const fullName: string = repo.data.full_name;
	assert.equal(fullName, 'example/project');
	const issues = yield* github.items('GET /repos/{owner}/{repo}/issues', repository).pipe(Stream.runCollect);
	const issueNumber: number = issues[0].number;
	assert.equal(issueNumber, 42);
});
assert.equal(requests, 0);
await Effect.runPromise(program.pipe(Effect.provide(layer)));
assert.equal(requests, 2);
assert.equal(operation('repos/get').route, 'GET /repos/{owner}/{repo}');
