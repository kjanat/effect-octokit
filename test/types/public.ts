import { expectTypeOf } from 'bun:test';
import { Effect } from 'effect';
import { Octokit } from 'octokit';
import type { OctokitError } from '../../src/effect/errors/index.ts';
import { fromOctokit, GitHub, layerFromOctokit } from '../../src/index.ts';
import { expectEffect } from './assertions.ts';

const raw = new Octokit();
const client = fromOctokit(raw);
const pull = client.rest.pulls.get({ owner: 'owner', repo: 'repo', pull_number: 1 });
const pullNumber: Effect.Effect<number, OctokitError> = Effect.map(pull, (response) => response.data.number);
const status: Effect.Effect<number, OctokitError> = Effect.map(pull, (response) => response.status);
expectEffect(client.rest.pulls.get());
expectEffect(client.rest.meta.get());
// @ts-expect-error The parameter object must include the required route fields.
expectEffect(client.rest.pulls.get({ owner: 'owner', repo: 'repo' }));
// @ts-expect-error pull_number is numeric.
expectEffect(client.rest.pulls.get({ owner: 'owner', repo: 'repo', pull_number: 'one' }));

const route = client.request('GET /repos/{owner}/{repo}/pulls/{pull_number}', {
	owner: 'owner',
	repo: 'repo',
	pull_number: 1,
});
const routeNumber: Effect.Effect<number, OctokitError> = Effect.map(
	route,
	(response) => response.data.number,
);
expectEffect(client.request({ method: 'GET', url: '/repos/{owner}/{repo}', owner: 'owner', repo: 'repo' }));
expectEffect(client.request('GET /some/custom/path'));
// @ts-expect-error An explicit route type cannot describe a different endpoint.
expectEffect(client.request<'GET /user'>('GET /repos/{owner}/{repo}'));
const options = client.request.endpoint.parse(client.request.endpoint.DEFAULTS);
const url: string = options.url;

expectTypeOf<Extract<keyof GitHub['Service'], 'rest' | 'paginate' | 'retry'>>().toBeNever();
const program = Effect.gen(function* () {
	const github = yield* GitHub;
	return yield* github.request('GET /repos/{owner}/{repo}/pulls/{pull_number}', {
		owner: 'owner',
		repo: 'repo',
		pull_number: 1,
	});
});
expectTypeOf<Effect.Success<typeof program>['data']['number']>().toEqualTypeOf<number>();
const provided = Effect.provide(program, layerFromOctokit(raw));
const noEnvironment: Effect.Effect<unknown, OctokitError> = provided;
const rawIdentity = client.use((instance, signal) => Promise.resolve([instance, signal] as const));
const typedIdentity: Effect.Effect<readonly [Octokit, AbortSignal], OctokitError> = rawIdentity;

const graphqlNamespace = { list: async () => 'REST GraphQL namespace' };
const collision = fromOctokit({ graphql: graphqlNamespace, rest: { graphql: graphqlNamespace } });
expectEffect(collision.rest.graphql.list());
// @ts-expect-error A REST namespace does not provide the GraphQL facade capability.
expectEffect(collision.graphql.list());

export { noEnvironment, pullNumber, routeNumber, status, typedIdentity, url };

const repos = { list: async () => ['repo'] };
const legacy = fromOctokit({ repos, rest: { repos } });
if (legacy.repos) expectEffect(legacy.repos.list());
// @ts-expect-error Legacy aliases reflect the SDK and cannot be overwritten on the facade.
legacy.repos = legacy.rest.repos;
