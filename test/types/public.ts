import { Effect } from 'effect';
import { Octokit } from 'octokit';
import { fromOctokit, GitHub, layerFromOctokit } from '../../src/index.ts';

const raw = new Octokit();
const client = fromOctokit(raw);
const pull = client.rest.pulls.get({ owner: 'owner', repo: 'repo', pull_number: 1 });
const pullNumber: Effect.Effect<number, unknown> = Effect.map(pull, (response) => response.data.number);
const status: Effect.Effect<number, unknown> = Effect.map(pull, (response) => response.status);
client.rest.pulls.get();
client.rest.meta.get();
// @ts-expect-error The parameter object must include the required route fields.
client.rest.pulls.get({ owner: 'owner', repo: 'repo' });
// @ts-expect-error pull_number is numeric.
client.rest.pulls.get({ owner: 'owner', repo: 'repo', pull_number: 'one' });

const route = client.request('GET /repos/{owner}/{repo}/pulls/{pull_number}', {
	owner: 'owner',
	repo: 'repo',
	pull_number: 1,
});
const routeNumber: Effect.Effect<number, unknown> = Effect.map(route, (response) => response.data.number);
client.request({ method: 'GET', url: '/repos/{owner}/{repo}', owner: 'owner', repo: 'repo' });
client.request('GET /some/custom/path');
const options = client.request.endpoint.parse(client.request.endpoint.DEFAULTS);
const url: string = options.url;

const program = Effect.gen(function* () {
	const github = yield* GitHub;
	return yield* github.rest.pulls.get({ owner: 'owner', repo: 'repo', pull_number: 1 });
});
const provided = Effect.provide(program, layerFromOctokit(raw));
const noEnvironment: Effect.Effect<unknown, unknown> = provided;
const rawIdentity = client.use((instance, signal) => Promise.resolve([instance, signal] as const));
const typedIdentity: Effect.Effect<readonly [Octokit, AbortSignal], unknown> = rawIdentity;
void [pullNumber, status, routeNumber, url, noEnvironment, typedIdentity];
