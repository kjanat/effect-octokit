import { expect, spyOn, test } from 'bun:test';
import { Clock, Duration, Effect, Fiber, Redacted } from 'effect';
import { HttpClient, HttpClientResponse } from 'effect/http';
import { TestClock } from 'effect/testing';
import { authenticateDevice, makeOAuthApp, makeOAuthWebHandler } from '../../src/oauth.ts';

const credentials = { clientId: 'client', clientSecret: Redacted.make('secret') };
const mock = (...responses: Response[]) => {
	const calls: { method: string; url: string; auth?: string; data: unknown }[] = [];
	const httpClient = HttpClient.make((request) =>
		Effect.sync(() => {
			const response = responses.shift();
			if (!response) throw Error('unexpected request');
			const data: unknown =
				request.body._tag === 'Uint8Array'
					? JSON.parse(new TextDecoder().decode(request.body.body))
					: undefined;
			calls.push({ method: request.method, url: request.url, auth: request.headers.authorization, data });
			return HttpClientResponse.fromWeb(request, response);
		}),
	);
	return { calls, httpClient };
};
const grant = () =>
	Response.json({
		access_token: 'access',
		scope: 'repo,read:user',
		refresh_token: 'refresh',
		expires_in: 1234,
	});

test('authorization generates fresh independent 32-byte state and verifier values', async () => {
	const app = await Effect.runPromise(makeOAuthApp(credentials));
	const authorize = app.authorizationUrl();
	const first = await Effect.runPromise(authorize);
	const second = await Effect.runPromise(authorize);
	const values = [first.state, second.state, Redacted.value(first.verifier), Redacted.value(second.verifier)];
	expect(new Set(values).size).toBe(4);
	for (const value of values) {
		expect(value).toMatch(/^[a-zA-Z0-9_-]{43}$/);
		expect(Buffer.from(value, 'base64url')).toHaveLength(32);
	}
	const supplied = await Effect.runPromise(app.authorizationUrl({ state: 'explicit' }));
	expect(new URL(supplied.url).searchParams.get('state')).toBe('explicit');
});

test('authorization reports a typed error when PKCE hashing fails', async () => {
	const app = await Effect.runPromise(makeOAuthApp(credentials));
	const failure = spyOn(crypto.subtle, 'digest').mockRejectedValueOnce(new Error('provider failed'));
	try {
		expect(await Effect.runPromise(Effect.flip(app.authorizationUrl()))).toMatchObject({
			_tag: 'OAuthError',
			code: 'authorization_url_failed',
		});
	} finally {
		failure.mockRestore();
	}
});

test('web flow binds the callback to its initiating browser and exchanges the PKCE verifier once', async () => {
	const { calls, httpClient } = mock(grant());
	const app = await Effect.runPromise(
		makeOAuthApp({ ...credentials, httpClient, scopes: ['repo', 'read:user'] }),
	);
	const redirectUri = 'https://example.com/oauth/callback';
	const handle = makeOAuthWebHandler(app, {
		redirectUri,
		onSuccess: (token) =>
			Effect.sync(() => {
				expect(Redacted.value(token.token)).toBe('access');
				expect(token.scopes).toEqual(['repo', 'read:user']);
				expect(token.expiresIn).toBe(1234);
				expect(JSON.stringify(token.refreshToken)).not.toContain('refresh');
				return new Response('ok');
			}),
	});
	expect(await Effect.runPromise(handle(new Request('https://example.com/other')))).toBeUndefined();
	const login = handle(new Request('https://example.com/oauth/login'));
	const start = await Effect.runPromise(login);
	expect(start?.status).toBe(302);
	const url = new URL(start?.headers.get('location') ?? '');
	expect(url.origin).toBe('https://github.com');
	expect(url.searchParams.get('scope')).toBe('repo read:user');
	expect(url.searchParams.get('code_challenge_method')).toBe('S256');
	expect(url.href).not.toContain('secret');
	const state = url.searchParams.get('state');
	expect((await Effect.runPromise(login))?.headers.get('location')).not.toEqual(url.href);
	const cookie = start?.headers.get('set-cookie')?.split(';')[0] ?? '';
	const callback = (value: string) =>
		handle(new Request(`${redirectUri}?code=example&state=${value}`, { headers: { cookie } }));
	expect((await Effect.runPromise(callback('invalid')))?.status).toBe(400);
	expect(calls).toHaveLength(0);
	const accepted = await Effect.runPromise(callback(state ?? ''));
	expect(accepted?.headers.get('set-cookie')).toContain('Max-Age=0');
	expect(await accepted?.text()).toBe('ok');
	const verifier = cookie.split('.')[1];
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
	expect(url.searchParams.get('code_challenge')).toBe(Buffer.from(digest).toString('base64url'));
	expect(calls[0].data).toEqual({
		client_id: 'client',
		client_secret: 'secret',
		code: 'example',
		code_verifier: verifier,
		redirect_uri: redirectUri,
	});
});
test('application grants use distinct methods and credentials, emit scoped events, and authorize user requests', async () => {
	const { calls, httpClient } = mock(
		grant(),
		grant(),
		Response.json({ scopes: ['repo'] }),
		Response.json({ token: 'new' }),
		Response.json({ token: 'scoped' }),
		new Response(null, { status: 204 }),
		new Response(null, { status: 204 }),
		Response.json({ login: 'example' }),
	);
	const app = await Effect.runPromise(
		makeOAuthApp({
			...credentials,
			clientType: 'github-app',
			httpClient,
			baseUrl: 'https://enterprise.example/api/v3',
		}),
	);
	const events: string[] = [];
	await Effect.runPromise(
		Effect.gen(function* () {
			yield* app.on('token.created', (event) =>
				Effect.sync(() => events.push(Redacted.value(event.grant.token))),
			);
			yield* app.exchangeCode({ code: 'code' });
		}).pipe(Effect.scoped),
	);
	const refreshed = await Effect.runPromise(app.refreshToken('old'));
	expect(Redacted.value(refreshed.token)).toBe('access');
	expect(events).toEqual(['access']);
	expect(calls[0].url).toBe('https://enterprise.example/login/oauth/access_token');
	expect(calls[1].data).toMatchObject({ grant_type: 'refresh_token', refresh_token: 'old' });
	expect((await Effect.runPromise(app.checkToken('access'))).scopes).toEqual(['repo']);
	expect(Redacted.value((await Effect.runPromise(app.resetToken('access'))).token)).toBe('new');
	expect(Redacted.value((await Effect.runPromise(app.scopeToken('new', { target: 'example' }))).token)).toBe(
		'scoped',
	);
	await Effect.runPromise(app.deleteToken('new'));
	await Effect.runPromise(app.deleteAuthorization('new'));
	expect(calls.slice(2).map((c) => `${c.method} ${new URL(c.url).pathname}`)).toEqual([
		'POST /api/v3/applications/client/token',
		'PATCH /api/v3/applications/client/token',
		'POST /api/v3/applications/client/token/scoped',
		'DELETE /api/v3/applications/client/token',
		'DELETE /api/v3/applications/client/grant',
	]);
	expect(calls[2].auth).toBe(`Basic ${btoa('client:secret')}`);
	const user = await Effect.runPromise(app.userClient(refreshed.token));
	await Effect.runPromise(user.raw('GET /user'));
	expect(calls[7].auth?.toLowerCase()).toBe('bearer access');
});
const challenge = {
	device_code: 'device',
	user_code: 'X',
	verification_uri: 'https://github.com/login/device',
	expires_in: 60,
	interval: 1,
};
test('device polling waits between attempts and respects slow_down', async () => {
	const times: number[] = [];
	const queue = [
		challenge,
		{ error: 'authorization_pending' },
		{ error: 'slow_down', interval: 6 },
		{ access_token: 'ok' },
	];
	const httpClient = HttpClient.make((request) =>
		Effect.gen(function* () {
			times.push(yield* Clock.currentTimeMillis);
			return HttpClientResponse.fromWeb(request, Response.json(queue.shift()));
		}),
	);
	await Effect.runPromise(
		Effect.gen(function* () {
			const fiber = yield* Effect.forkChild(
				authenticateDevice({ clientId: 'public', httpClient }, (verification) =>
					Effect.sync(() => expect(verification).toEqual(challenge)),
				),
			);
			yield* TestClock.adjust(Duration.seconds(10));
			const result = yield* Fiber.join(fiber);
			expect(Redacted.value(result.token)).toBe('ok');
			expect(times.map((t) => t - times[0])).toEqual([0, 1000, 2000, 8000]);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});
test('interrupting verification prevents polling and a failed callback keeps its error', async () => {
	const { calls, httpClient } = mock(Response.json(challenge), Response.json(challenge));
	const options = { clientId: 'public', httpClient };
	const begun = Promise.withResolvers<void>();
	const controller = new AbortController();
	const result = Effect.runPromiseExit(
		authenticateDevice(options, () => Effect.sync(() => begun.resolve()).pipe(Effect.andThen(Effect.never))),
		{ signal: controller.signal },
	);
	await begun.promise;
	controller.abort();
	expect((await result)._tag).toBe('Failure');
	expect(
		await Effect.runPromise(authenticateDevice(options, () => Effect.fail('stop')).pipe(Effect.flip)),
	).toBe('stop');
	expect(calls).toHaveLength(2);
});
test('unsuccessful exchanges do not publish tokens or reveal sensitive response data', async () => {
	const { httpClient } = mock(
		Response.json({ error: 'bad_verification_code' }),
		Response.json({ invalid: 'sensitive' }),
		Response.json({ message: 'sensitive' }, { status: 403 }),
	);
	const app = await Effect.runPromise(makeOAuthApp({ ...credentials, httpClient }));
	for (const code of ['bad_verification_code', 'invalid_response', 'http_error']) {
		const error = await Effect.runPromise(app.exchangeCode({ code: 'invalid' }).pipe(Effect.flip));
		expect(error.code).toBe(code);
		expect(JSON.stringify(error)).not.toContain('sensitive');
	}
});

test('a scoped listener expires with its scope and propagates sanitized errors', async () => {
	const { httpClient } = mock(grant(), grant());
	const app = await Effect.runPromise(makeOAuthApp({ ...credentials, httpClient }));
	const exchange = app.exchangeCode({ code: 'code' });
	const failure = await Effect.runPromise(
		Effect.gen(function* () {
			yield* app.on('token.created', () => Effect.fail('sensitive'));
			return yield* Effect.flip(exchange);
		}).pipe(Effect.scoped),
	);
	expect(failure.code).toBe('listener_failed');
	expect(JSON.stringify(failure)).not.toContain('sensitive');
	expect(Redacted.value((await Effect.runPromise(exchange)).token)).toBe('access');
});

test('interrupting a token exchange cancels the HTTP request before emitting an event', async () => {
	const entered = Promise.withResolvers<void>();
	const ended = Promise.withResolvers<void>();
	const httpClient = HttpClient.make(() =>
		Effect.callback<never>(() => {
			entered.resolve();
			return Effect.sync(() => ended.resolve());
		}),
	);
	const app = await Effect.runPromise(makeOAuthApp({ ...credentials, httpClient }));
	const controller = new AbortController();
	let emitted = false;
	const result = Effect.runPromiseExit(
		Effect.gen(function* () {
			yield* app.on('token.created', () =>
				Effect.sync(() => {
					emitted = true;
				}),
			);
			return yield* app.exchangeCode({ code: 'code' });
		}).pipe(Effect.scoped),
		{ signal: controller.signal },
	);
	await entered.promise;
	controller.abort();
	expect((await result)._tag).toBe('Failure');
	await ended.promise;
	expect(emitted).toBeFalse();
});

test('polling stops on expiry or denial', async () => {
	for (const [code, error] of [
		['expired_token', 'authorization_pending'],
		['access_denied', 'access_denied'],
	]) {
		const { calls, httpClient } = mock(
			Response.json({ ...challenge, interval: 2, expires_in: 3 }),
			Response.json({ error }),
		);
		await Effect.runPromise(
			Effect.gen(function* () {
				const fiber = yield* Effect.forkChild(
					Effect.flip(authenticateDevice({ clientId: 'public', httpClient }, () => Effect.void)),
				);
				yield* TestClock.adjust(Duration.seconds(10));
				expect((yield* Fiber.join(fiber)).code).toBe(code);
				expect(calls).toHaveLength(2);
			}).pipe(Effect.provide(TestClock.layer())),
		);
	}
});
