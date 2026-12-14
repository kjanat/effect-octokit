import assert from 'node:assert/strict';
import { GitHub } from '@kjanat/effect-octokit';
import { graphql } from '@kjanat/effect-octokit/graphql';
import { GitHubReads, InvalidRead } from '@kjanat/effect-octokit/reads';
import { Effect, Layer, Schema } from 'effect';
import { GraphQL } from 'effect/graphql';

const withParser = process.argv[2] === 'with-graphql';
const viewer = GraphQL.query('Viewer', {
	document: 'query Viewer { viewer { login } }',
	result: Schema.Struct({ viewer: Schema.Struct({ login: Schema.String }) }),
});
let requests = 0;
const layer = GitHub.layer({
	fetch: async (url) => {
		requests++;
		if (url.endsWith('/graphql')) return Response.json({ data: { viewer: { login: 'example' } } });
		return Response.json({ name: 'project' });
	},
});
const program = Effect.gen(function* () {
	const reads = yield* GitHubReads;
	const project = yield* reads.repository({ owner: 'example', repo: 'project' }, ['name']);
	assert.equal(project.name, 'project');
	const user = yield* graphql(viewer.document, viewer.result);
	assert.equal(user.viewer.login, 'example');
	const lookup = reads.query(viewer, {});
	if (withParser) {
		assert.equal((yield* lookup).viewer.login, 'example');
		const malformed = GraphQL.query('Viewer', { document: 'query Viewer {', result: viewer.result });
		const failure = yield* Effect.flip(reads.query(malformed, {}));
		assert.ok(failure instanceof InvalidRead);
		assert.equal(failure.message, 'Invalid GraphQL document');
	} else {
		const failure = yield* Effect.flip(lookup);
		assert.ok(failure instanceof InvalidRead);
		assert.match(failure.message, /Install graphql@\^17/);
	}
});
await Effect.runPromise(program.pipe(Effect.provide(GitHubReads.layer().pipe(Layer.provideMerge(layer)))));
assert.equal(requests, withParser ? 3 : 2);
