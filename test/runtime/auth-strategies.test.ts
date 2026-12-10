import { expect, test } from 'bun:test';
import { createAppAuth } from '@octokit/auth-app';
import { createCallbackAuth } from '@octokit/auth-callback';
import { createTokenAuth } from '@octokit/auth-token';
import { Octokit } from '@octokit/core';
import { Effect } from 'effect';
import { fromOctokit } from '../../src/index.ts';
import { bindAppStrategy, bindStrategy, createStrategy } from '../../src/octokit/auth/strategies.ts';
import { requestUrl } from '../../tools/fixtures/request.ts';

test('strategy acquisition and authentication are lazy and preserve token classification', async () => {
	let constructed = 0;
	const acquisition = createStrategy((token: string) => {
		constructed++;
		return createTokenAuth(token);
	}, 'ghs_synthetic');
	expect(constructed).toBe(0);
	const auth = await Effect.runPromise(acquisition);
	expect(constructed).toBe(1);
	expect(await Effect.runPromise(auth())).toEqual(await createTokenAuth('ghs_synthetic')());
});

test('callback errors remain in the Effect error channel and callbacks are lazy', async () => {
	const error = new Error('credential callback failed');
	let calls = 0;
	const auth = bindStrategy(
		createCallbackAuth({
			callback: async () => {
				calls++;
				throw error;
			},
		}),
	);
	const effect = auth();
	expect(calls).toBe(0);
	const failure = await Effect.runPromise(Effect.flip(effect));
	expect(failure.originalCause).toBe(error);
	expect(calls).toBe(1);
});

test('app strategies retain installation and permission context and factory results', async () => {
	const requests: string[] = [];
	const octokit = new Octokit({
		request: {
			fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
				requests.push(`${requestUrl(input).href} ${await new Response(init?.body).text()}`);
				return new Response(
					JSON.stringify({
						token: `token-${requests.length}`,
						expires_at: '2099-01-01T00:00:00Z',
						permissions: { issues: 'read' },
						repository_selection: 'all',
					}),
					{ status: 201, headers: { 'content-type': 'application/json' } },
				);
			},
		},
	});
	const raw = createAppAuth({
		appId: 1,
		request: octokit.request,
		createJwt: async () => ({ jwt: 'synthetic-jwt', expiresAt: '2099-01-01T00:00:00Z' }),
	});
	const auth = bindAppStrategy(raw);
	const first = await Effect.runPromise(
		auth({ type: 'installation', installationId: 1, permissions: { issues: 'read' } }),
	);
	const second = await Effect.runPromise(
		auth({ type: 'installation', installationId: 2, permissions: { issues: 'write' } }),
	);
	expect(first.token).toBe('token-1');
	expect(second.token).toBe('token-2');
	expect(requests).toHaveLength(2);
	const result = await Effect.runPromise(
		auth({ type: 'installation', installationId: 1, factory: () => ({ client: 42 }) }),
	);
	const typedResult: { client: number } = result;
	expect(typedResult).toEqual({ client: 42 });
});

test('strategy hook authenticates a request using the original strategy', async () => {
	const authorizations: Array<string | null> = [];
	const client = new Octokit({
		request: {
			fetch: async (_input: RequestInfo | URL, init?: RequestInit) => {
				authorizations.push(new Headers(init?.headers).get('authorization'));
				return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
			},
		},
	});
	const auth = bindStrategy(createTokenAuth('synthetic-token'));
	const request = auth.hook(client.request, 'GET /user');
	expect(authorizations).toEqual([]);
	expect((await Effect.runPromise(request)).status).toBe(200);
	expect(authorizations).toEqual(['token synthetic-token']);
});

test('OAuth app factory results are retained', async () => {
	const { createOAuthAppAuth } = await import('@octokit/auth-oauth-app');
	const { bindOAuthAppStrategy } = await import('../../src/octokit/auth/strategies.ts');
	const auth = bindOAuthAppStrategy(createOAuthAppAuth({ clientId: 'id', clientSecret: 'secret' }));
	const result: { client: number } = await Effect.runPromise(
		auth({
			type: 'oauth-user',
			code: 'synthetic',
			factory: () => ({ client: 7 }),
		}),
	);
	expect(result).toEqual({ client: 7 });
});

test('binding an overloaded custom strategy and hook preserves each call shape', async () => {
	function authenticate(options: { type: 'token' }): Promise<string>;
	function authenticate(options: { type: 'numeric'; value: number }): Promise<number>;
	async function authenticate(
		options: { type: 'token' } | { type: 'numeric'; value: number },
	): Promise<string | number> {
		return options.type === 'token' ? 'token' : options.value;
	}
	function hook(this: { label: string }, value: string): Promise<string>;
	function hook(this: { label: string }, value: number, multiplier: number): Promise<number>;
	async function hook(
		this: { label: string },
		value: string | number,
		multiplier = 1,
	): Promise<string | number> {
		return typeof value === 'string' ? `${this.label}:${value}` : value * multiplier;
	}
	const auth = bindStrategy(Object.assign(authenticate, { hook, label: 'hook' }));

	expect(await Effect.runPromise(auth({ type: 'token' }))).toBe('token');
	expect(await Effect.runPromise(auth({ type: 'numeric', value: 17 }))).toBe(17);
	expect(await Effect.runPromise(auth.hook('payload'))).toBe('hook:payload');
	expect(await Effect.runPromise(auth.hook(21, 2))).toBe(42);
});

test('the client facade lifts a synchronous authenticator lazily', async () => {
	let calls = 0;
	const client = fromOctokit({
		auth(token: string) {
			calls++;
			return { token };
		},
	});
	const authentication = client.auth('value');
	expect(calls).toBe(0);
	const result: { token: string } = await Effect.runPromise(authentication);
	expect(result).toEqual({ token: 'value' });
	expect(calls).toBe(1);
});
