import { expect, test } from 'bun:test';
import { Effect, Fiber, Layer, Schema } from 'effect';
import { GraphQL } from 'effect/graphql';
import { buildSchema, parse, validate } from 'graphql';
import { GitHub } from '../../src/index.ts';
import { GitHubReads } from '../../src/reads/index.ts';

const target = { owner: 'acme', repo: 'one' };
const item = { ...target, number: 7 };
interface Wire {
	query: string;
	variables: Record<string, string | number>;
	operationName: string;
}
type Fetch = (url: string, init: RequestInit) => Promise<Response>;
const client = (fetch: Fetch) => ({
	fetch,
});
const concurrently = { concurrency: 'unbounded' } as const;

test('independent consumers share one POST, one repository root and the union of their fields', async () => {
	const requests: Wire[] = [];
	const layer = GitHubReads.layerToken(
		'abc',
		client(async (url, init) => {
			expect(url).toBe('https://api.github.com/graphql');
			expect(new Headers(init.headers).get('authorization')).toBe('Bearer abc');
			requests.push(JSON.parse(bodyText(init.body)));
			return Response.json({
				data: { r0: { name: 'one', n1: { title: 'hello', number: 7 }, n2: { isDraft: true } } },
			});
		}),
	);
	const values = await Effect.runPromise(
		Effect.gen(function* () {
			const reads = yield* GitHubReads;
			const title = reads.issue(item, ['title']);
			return yield* Effect.all(
				[
					reads.repository(target, ['name']),
					title,
					reads.issue(item, ['number', 'title']),
					reads.pullRequest(item, ['isDraft']),
					title,
				],
				concurrently,
			);
		}).pipe(Effect.provide(layer)),
	);
	expect(values).toEqual([
		{ name: 'one' },
		{ title: 'hello' },
		{ number: 7, title: 'hello' },
		{ isDraft: true },
		{ title: 'hello' },
	]);
	expect(requests).toHaveLength(1);
	const [{ query, variables, operationName }] = requests;
	expect(validateGitHubQuery(query)).toEqual([]);
	expect(operationName).toBe('GitHubReads');
	expect(query).toContain(
		'r0:repository(owner:$o0,name:$r0){name n1:issue(number:$n1){title number} n2:pullRequest(number:$n2){isDraft}}',
	);
	expect(variables).toEqual({ o0: 'acme', r0: 'one', n1: 7, n2: 7 });
});

test('REST-only selections absorb compatible reads of the same entity; GHES uses its GraphQL URL', async () => {
	const urls: string[] = [];
	const layer = GitHubReads.layerToken('abc', {
		...client(async (url) => {
			urls.push(url);
			return url.endsWith('/graphql')
				? Response.json({ data: { r0: { n0: { title: 'PR' } } } })
				: Response.json({ name: 'one', network_count: 10 });
		}),
		baseUrl: 'https://enterprise.test/api/v3',
	});
	const values = await Effect.runPromise(
		Effect.gen(function* () {
			const reads = yield* GitHubReads;
			return yield* Effect.all(
				[
					reads.repository(target, ['networkCount']),
					reads.repository(target, ['name']),
					reads.pullRequest(item, ['title']),
				],
				concurrently,
			);
		}).pipe(Effect.provide(layer)),
	);
	expect(values).toEqual([{ networkCount: 10 }, { name: 'one' }, { title: 'PR' }]);
	expect(urls.sort()).toEqual([
		'https://enterprise.test/api/graphql',
		'https://enterprise.test/api/v3/repos/acme/one',
	]);
});

test('anonymous reads share REST requests and expose the same projection', async () => {
	let calls = 0;
	const layer = GitHubReads.layer().pipe(
		Layer.provide(
			GitHub.layer(
				client(async () => {
					calls++;
					return Response.json({ title: 'PR', head: { ref: 'feature' }, state: 'closed', body: null });
				}),
			),
		),
	);
	const values = await Effect.runPromise(
		Effect.gen(function* () {
			const reads = yield* GitHubReads;
			return yield* Effect.all(
				[reads.pullRequest(item, ['title', 'headRefName']), reads.pullRequest(item, ['closed', 'body'])],
				concurrently,
			);
		}).pipe(Effect.provide(layer)),
	);
	expect(values).toEqual([
		{ title: 'PR', headRefName: 'feature' },
		{ closed: true, body: '' },
	]);
	expect(calls).toBe(1);
});

test('opaque credentials are resolved on independent REST reads', async () => {
	let calls = 0;
	const layer = GitHubReads.layer().pipe(
		Layer.provide(
			GitHub.layer({
				token: Effect.sync(() => String(++calls)),
				...client(async (_url, init) =>
					Response.json({ name: new Headers(init.headers).get('authorization') }),
				),
			}),
		),
	);
	const values = await Effect.runPromise(
		Effect.gen(function* () {
			const reads = yield* GitHubReads;
			return yield* Effect.all(
				[reads.repository(target, ['name']), reads.repository(target, ['name'])],
				concurrently,
			);
		}).pipe(Effect.provide(layer)),
	);
	expect(values.map((v) => v.name).sort()).toEqual(['Bearer 1', 'Bearer 2']);
});

test('errors are routed by entity and selected field, with no REST replay', async () => {
	let posts = 0;
	const layer = GitHubReads.layerToken(
		'abc',
		client(async () => {
			posts++;
			return Response.json({
				data: { r0: { description: null, name: 'one', n1: null } },
				errors: [
					{ message: 'denied', path: ['r0', 'description'] },
					{ message: 'missing', type: 'NOT_FOUND', path: ['r0', 'n1'] },
				],
			});
		}),
	);
	const values = await Effect.runPromise(
		Effect.gen(function* () {
			const reads = yield* GitHubReads;
			return yield* Effect.all(
				[
					reads.repository(target, ['description']).pipe(Effect.flip),
					reads.repository(target, ['name']),
					reads.issue(item, ['title']).pipe(Effect.flip),
				],
				concurrently,
			);
		}).pipe(Effect.provide(layer)),
	);
	expect(values[0]._tag).toBe('GraphQLClientError');
	expect(values[1]).toEqual({ name: 'one' });
	expect(values[2]._tag).toBe('ReadNotFound');
	expect(posts).toBe(1);
});

test('limits combined queries, uses variables for values, and starts fresh after each request window', async () => {
	const wires: Wire[] = [];
	const layer = GitHubReads.layerToken(
		'abc',
		client(async (_url, init) => {
			const req: Wire = JSON.parse(bodyText(init.body));
			wires.push(req);
			const data = Object.fromEntries(
				Object.keys(req.variables)
					.filter((key) => key.startsWith('r'))
					.map((key) => [key, { name: req.variables[key] }]),
			);
			return Response.json({ data });
		}),
		{ maxBatchSize: 2 },
	);
	await Effect.runPromise(
		Effect.gen(function* () {
			const reads = yield* GitHubReads;
			const keys = ['x', 'y', 'z', 'w', 'v'];
			const results = yield* Effect.forEach(
				keys,
				(repo) => reads.repository({ ...target, repo }, ['name']),
				concurrently,
			);
			expect(results.map((v) => v.name)).toEqual(keys);
			yield* reads.repository({ ...target, repo: 'x' }, ['name']);
		}).pipe(Effect.provide(layer)),
	);
	expect(wires).toHaveLength(4);
	expect(wires.map((w) => Object.keys(w.variables).length).sort((a, b) => a - b)).toEqual([2, 2, 4, 4]);
});

const User = GraphQL.query('UserLogin', {
	document: {
		variables: [{ name: 'login', body: 'String!' }],
		selections: [{ name: 'user', body: ['(login:$', 'login', '){login}'] }],
		fragments: [],
	},
	variables: { login: Schema.String },
	result: Schema.Struct({ user: Schema.NullOr(Schema.Struct({ login: Schema.String })) }),
});
test('generated lookups for user data coalesce by operation and encoded variables', async () => {
	const wires: Wire[] = [];
	const layer = GitHubReads.layerToken(
		'abc',
		client(async (_url, init) => {
			const wire: Wire = JSON.parse(bodyText(init.body));
			wires.push(wire);
			const data = Object.fromEntries(
				Object.entries(wire.variables).map(([v, login]) => [v.replace('login', 'user'), { login }]),
			);
			return Response.json({ data });
		}),
	);
	const values = await Effect.runPromise(
		Effect.gen(function* () {
			const reads = yield* GitHubReads;
			return yield* Effect.forEach(
				['alice', 'bob', 'alice'],
				(login) => reads.query(User, { login }),
				concurrently,
			);
		}).pipe(Effect.provide(layer)),
	);
	expect(values.map((v) => v.user?.login)).toEqual(['alice', 'bob', 'alice']);
	expect(wires).toHaveLength(1);
	expect(validateGitHubQuery(wires[0].query)).toEqual([]);
	expect(wires[0].variables).toEqual({ _0_login: 'alice', _1_login: 'bob' });
});

test('a plain GraphQL document executes intact', async () => {
	const Viewer = GraphQL.query('Viewer', {
		document: 'query Viewer{viewer{login}}',
		result: Schema.Struct({ viewer: Schema.Struct({ login: Schema.String }) }),
	});
	const layer = GitHubReads.layerToken(
		'abc',
		client(async (_url, init) => {
			expect(JSON.parse(bodyText(init.body)).query).toBe(Viewer.document);
			return Response.json({ data: { viewer: { login: 'kai' } } });
		}),
	);
	const result = await Effect.runPromise(
		Effect.flatMap(GitHubReads, (reads) => reads.query(Viewer, {})).pipe(Effect.provide(layer)),
	);
	expect(result.viewer.login).toBe('kai');
});

test('an HTTP throttle fails the batch once with the response metadata', async () => {
	let calls = 0;
	const layer = GitHubReads.layerToken(
		'abc',
		client(async (url) => {
			calls++;
			expect(url).toEndWith('/graphql');
			return Response.json(
				{ message: 'secondary rate limit' },
				{ status: 429, headers: { 'retry-after': '60' } },
			);
		}),
	);
	const errors = await Effect.runPromise(
		Effect.flatMap(GitHubReads, (reads) =>
			Effect.all(
				[
					reads.repository(target, ['name']).pipe(Effect.flip),
					reads.issue(item, ['title']).pipe(Effect.flip),
				],
				concurrently,
			),
		).pipe(Effect.provide(layer)),
	);
	for (const error of errors) {
		expect(error._tag).toBe('GraphQLClientError');
		if (error._tag !== 'GraphQLClientError' || error.reason._tag !== 'TransportError')
			throw Error('missing transport error');
		expect(error.reason.status).toBe(429);
		expect(error.reason.headers?.['retry-after']).toBe('60');
	}
	expect(calls).toBe(1);
});

test('an unattributed error fails the whole graph query; invalid fields cause no traffic', async () => {
	let calls = 0;
	const layer = GitHubReads.layerToken(
		'abc',
		client(async () => {
			calls++;
			return Response.json({
				data: { r0: { name: 'one' } },
				errors: [{ path: ['unexpected'], message: 'denied' }],
			});
		}),
	);
	const errors = await Effect.runPromise(
		Effect.gen(function* () {
			const reads = yield* GitHubReads;
			// @ts-expect-error Runtime consumers can pass unsupported field names.
			const invalid = yield* reads.repository(target, ['constructor']).pipe(Effect.flip);
			return [invalid, yield* reads.repository(target, ['name']).pipe(Effect.flip)];
		}).pipe(Effect.provide(layer)),
	);
	expect(errors.map((e) => e._tag)).toEqual(['InvalidRead', 'GraphQLClientError']);
	expect(calls).toBe(1);
});

test('the final interrupted waiter aborts fetch while an active sibling keeps it alive', async () => {
	const start = Promise.withResolvers<AbortSignal>();
	const response = Promise.withResolvers<Response>();
	let calls = 0;
	const layer = GitHubReads.layerToken(
		'abc',
		client(async (_url, init) => {
			calls++;
			if (!init.signal) throw Error('missing signal');
			start.resolve(init.signal);
			return response.promise;
		}),
	);
	await Effect.runPromise(
		Effect.gen(function* () {
			const reads = yield* GitHubReads;
			const first = yield* reads.repository(target, ['name']).pipe(Effect.forkChild);
			const second = yield* reads.repository(target, ['description']).pipe(Effect.forkChild);
			const signal = yield* Effect.promise(() => start.promise);
			yield* Fiber.interrupt(first);
			expect(signal.aborted).toBe(false);
			yield* Fiber.interrupt(second);
			yield* Effect.yieldNow;
			expect(signal.aborted).toBe(true);
			response.resolve(Response.json({ data: {} }));
		}).pipe(Effect.provide(layer)),
	);
	expect(calls).toBe(1);
});

test('one shared transport gate limits concurrent REST, planned GraphQL and generated queries', async () => {
	const full = Promise.withResolvers<void>(),
		release = Promise.withResolvers<void>();
	let active = 0,
		peak = 0,
		calls = 0;
	const layer = GitHubReads.layerToken(
		'token',
		client(async (url, init) => {
			active++;
			calls++;
			peak = Math.max(peak, active);
			if (active === 2) full.resolve();
			await release.promise;
			active--;
			if (!url.endsWith('/graphql')) return Response.json({ network_count: 8 });
			const req: Wire = JSON.parse(bodyText(init.body));
			return Response.json({
				data: req.operationName === 'UserLogin' ? { _0_user: { login: 'x' } } : { r0: { name: 'repo' } },
			});
		}),
		{ maxBatchSize: 1, concurrency: 2 },
	);
	await Effect.runPromise(
		Effect.gen(function* () {
			const read = yield* GitHubReads;
			const work = yield* Effect.all(
				[
					read.query(User, { login: 'x' }),
					read.repository(target, ['networkCount']),
					...['b', 'c', 'd'].map((repo) => read.repository({ ...target, repo }, ['name'])),
				],
				concurrently,
			).pipe(Effect.forkChild);
			yield* Effect.promise(() => full.promise);
			expect(calls).toBe(2);
			release.resolve();
			yield* Fiber.join(work);
		}).pipe(Effect.provide(layer)),
	);
	expect([calls, peak]).toEqual([5, 2]);
});

test('bad data fails only callers that need the malformed field', async () => {
	const layer = GitHubReads.layerToken(
		'token',
		client(async () => Response.json({ data: { r0: { name: 'x', isPrivate: 'yes' } } })),
	);
	const [ok, bad] = await Effect.runPromise(
		Effect.flatMap(GitHubReads, (read) =>
			Effect.all(
				[read.repository(target, ['name']), read.repository(target, ['isPrivate']).pipe(Effect.flip)],
				concurrently,
			),
		).pipe(Effect.provide(layer)),
	);
	expect(ok).toEqual({ name: 'x' });
	expect(bad._tag).toBe('SchemaError');
});

test('the selected operation in a read document must be a query', async () => {
	const document =
		'query Viewer { viewer { login } } mutation Star($id: ID!) { addStar(input: {starrableId: $id}) { clientMutationId } }';
	const mislabeled = GraphQL.query('Star', {
		document,
		variables: { id: Schema.String },
		result: Schema.Struct({ addStar: Schema.Unknown }),
	});
	let calls = 0;
	const layer = GitHubReads.layerToken(
		'abc',
		client(async () => {
			calls++;
			return Response.json({ data: {} });
		}),
	);
	const fail = await Effect.runPromise(
		Effect.flatMap(GitHubReads, (read) => read.query(mislabeled, { id: 'repo' })).pipe(
			Effect.provide(layer),
			Effect.flip,
		),
	);
	expect(fail._tag).toBe('InvalidRead');
	expect(calls).toBe(0);
});

test('reads from separate Effect.fn and withSpan callers share one GraphQL request', async () => {
	const wires: Wire[] = [];
	const layer = GitHubReads.layerToken(
		'abc',
		client(async (_url, init) => {
			const wire: Wire = JSON.parse(bodyText(init.body));
			wires.push(wire);
			return Response.json({
				data:
					wire.operationName === 'UserLogin'
						? { _0_user: { login: 'alice' }, _1_user: { login: 'bob' } }
						: { r0: { n0: { title: 'first' }, n1: { title: 'second' } } },
			});
		}),
	);
	const loadIssueTitle = Effect.fn('loadIssueTitle')(function* (number: number) {
		const reads = yield* GitHubReads;
		return yield* reads.issue({ ...target, number }, ['title']);
	});
	const loadUserLogin = Effect.fn('loadUserLogin')(function* (login: string) {
		const reads = yield* GitHubReads;
		return yield* reads.query(User, { login });
	});
	const values = await Effect.runPromise(
		Effect.gen(function* () {
			const reads = yield* GitHubReads;
			return yield* Effect.all(
				[
					loadIssueTitle(1),
					reads.issue({ ...target, number: 2 }, ['title']).pipe(Effect.withSpan('second issue')),
					loadUserLogin('alice'),
					reads.query(User, { login: 'bob' }).pipe(Effect.withSpan('second user')),
				],
				concurrently,
			);
		}).pipe(Effect.provide(layer)),
	);
	expect(values).toEqual([
		{ title: 'first' },
		{ title: 'second' },
		{ user: { login: 'alice' } },
		{ user: { login: 'bob' } },
	]);
	expect(wires.map((wire) => wire.operationName).sort()).toEqual(['GitHubReads', 'UserLogin']);
});

test('a query result that does not match its schema fails with a schema error', async () => {
	const layer = GitHubReads.layerToken(
		'abc',
		client(async () => Response.json({ data: { _0_user: { login: 42 } } })),
	);
	const failure = await Effect.runPromise(
		Effect.flatMap(GitHubReads, (reads) => reads.query(User, { login: 'alice' })).pipe(
			Effect.provide(layer),
			Effect.flip,
		),
	);
	expect(failure._tag).toBe('SchemaError');
});

test('invalid owners and item numbers fail before any request', async () => {
	let calls = 0;
	const layer = GitHubReads.layerToken(
		'abc',
		client(async () => {
			calls++;
			return Response.json({ data: {} });
		}),
	);
	const failures = await Effect.runPromise(
		Effect.flatMap(GitHubReads, (reads) =>
			Effect.all([
				reads.repository({ owner: '..', repo: 'one' }, ['name']).pipe(Effect.flip),
				reads.repository({ owner: 'acme', repo: 'a/b' }, ['name']).pipe(Effect.flip),
				reads.issue({ ...target, number: 0 }, ['title']).pipe(Effect.flip),
				reads.pullRequest({ ...target, number: 1.5 }, ['title']).pipe(Effect.flip),
			]),
		).pipe(Effect.provide(layer)),
	);
	expect(failures.map((failure) => failure._tag)).toEqual([
		'InvalidRead',
		'InvalidRead',
		'InvalidRead',
		'InvalidRead',
	]);
	expect(calls).toBe(0);
});

function bodyText(body: BodyInit | null | undefined) {
	if (typeof body === 'string') return body;
	if (body instanceof Uint8Array) return new TextDecoder().decode(body);
	throw new TypeError('Expected JSON request bytes');
}

const readSchema = buildSchema(`
	type Query {
		repository(owner: String!, name: String!): Repository
		user(login: String!): User
	}
	type User { login: String! }
	type Repository {
		name: String!
		issue(number: Int!): Issue
		pullRequest(number: Int!): PullRequest
	}
	type Issue { number: Int!, title: String! }
	type PullRequest { isDraft: Boolean! }
`);
function validateGitHubQuery(query: string) {
	return validate(readSchema, parse(query));
}

test('REST issue reads reject pull requests and map missing issues to ReadNotFound', async () => {
	const layer = GitHubReads.layer().pipe(
		Layer.provide(
			GitHub.layer(
				client(async (url) =>
					url.endsWith('/7')
						? Response.json({ title: 'Pull request', pull_request: {} })
						: Response.json({ message: 'Not Found' }, { status: 404 }),
				),
			),
		),
	);
	const failures = await Effect.runPromise(
		Effect.flatMap(GitHubReads, (reads) =>
			Effect.forEach(
				[7, 8],
				(number) => reads.issue({ ...target, number }, ['title']).pipe(Effect.flip),
				concurrently,
			),
		).pipe(Effect.provide(layer)),
	);
	expect(failures.map((failure) => failure._tag)).toEqual(['ReadNotFound', 'ReadNotFound']);
});

test('each GitHub layer scopes its batched requests to its own token', async () => {
	const projection = Effect.flatMap(GitHubReads, (reads) => reads.repository(target, ['name']));
	const values = await Effect.runPromise(
		Effect.forEach(
			['alice', 'bob'],
			(token) =>
				projection.pipe(
					Effect.provide(
						GitHubReads.layerToken(
							token,
							client(async (_url, init) =>
								Response.json({ data: { r0: { name: new Headers(init.headers).get('authorization') } } }),
							),
						),
					),
				),
			concurrently,
		),
	);
	expect(values).toEqual([{ name: 'Bearer alice' }, { name: 'Bearer bob' }]);
});
