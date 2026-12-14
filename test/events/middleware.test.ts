import { expect, test } from 'bun:test';
import { createServer } from 'node:http';
import { Effect, Exit, Scope } from 'effect';
import { lambdaHandler } from '../../src/middleware/lambda.ts';
import { nodeHandler } from '../../src/middleware/node.ts';
import { webhooksHandler } from '../../src/middleware/web.ts';
import { makeWebhooks } from '../../src/webhooks.ts';

const run = Effect.runPromise;
const payload = '{"zen":"héllo 🌍"}';
const hooks = await run(makeWebhooks({ secret: 's' }));
const headers = {
	'content-type': 'application/json',
	'x-github-event': 'ping',
	'x-github-delivery': 'delivery',
	'x-hub-signature-256': await run(hooks.sign(payload)),
};
const url = 'https://example.test/api/github/webhooks';

test('web middleware verifies bytes, enforces limits and ignores unrelated routes', async () => {
	const handle = webhooksHandler(hooks);
	const input = { method: 'POST', headers, body: payload };
	expect(await run(handle(new Request(`${url}/other`, input)))).toBeUndefined();
	expect((await run(handle(new Request(url))))?.status).toBe(405);
	expect((await run(handle(new Request(url, { ...input, headers: {} }))))?.status).toBe(400);
	expect((await run(handle(new Request(url, { ...input, body: `${payload} ` }))))?.status).toBe(401);
	expect(
		(await run(handle(new Request(url, { ...input, headers: { ...headers, 'content-type': 'text/plain' } }))))
			?.status,
	).toBe(415);
	const limit = webhooksHandler(hooks, { maxBytes: 3 });
	expect((await run(limit(new Request(url, input))))?.status).toBe(413);
	expect(
		(await run(limit(new Request(url, { ...input, headers: { ...headers, 'content-length': '100' } }))))
			?.status,
	).toBe(413);
	const request = new Request(url, input);
	const result = handle(request);
	expect(request.bodyUsed).toBe(false);
	expect((await run(result))?.status).toBe(200);
	expect((await run(result))?.status).toBe(400);
	const form = new URLSearchParams({ payload }).toString();
	expect(
		(
			await run(
				handle(
					new Request(url, {
						method: 'POST',
						headers: {
							...headers,
							'content-type': 'application/x-www-form-urlencoded',
							'x-hub-signature-256': await run(hooks.sign(form)),
						},
						body: form,
					}),
				),
			)
		)?.status,
	).toBe(200);
});
test('acknowledges only verified deliveries and scopes pending handlers', async () => {
	const scope = await run(Scope.make());
	const done = Promise.withResolvers<void>();
	const release = Promise.withResolvers<void>();
	await run(
		hooks
			.on('ping', () => Effect.promise(() => release.promise).pipe(Effect.andThen(Effect.sync(done.resolve))))
			.pipe(Scope.provide(scope)),
	);
	const handle = webhooksHandler(hooks, { acknowledgeAfter: { duration: '5 millis', scope } });
	expect((await run(handle(new Request(url, { method: 'POST', headers, body: payload }))))?.status).toBe(202);
	release.resolve();
	await done.promise;
	await run(Scope.close(scope, Exit.void));
});
test('Lambda v2 handles base64, UTF-8, cookies, redirects and misses', async () => {
	const event = {
		rawPath: '/api/github/webhooks',
		requestContext: { http: { method: 'POST' } },
		headers,
		body: Buffer.from(payload).toString('base64'),
		isBase64Encoded: true,
	};
	const lambda = lambdaHandler(webhooksHandler(hooks));
	expect((await run(lambda(event)))?.statusCode).toBe(200);
	expect((await run(lambda({ ...event, body: '!!' })))?.statusCode).toBe(400);
	expect(await run(lambda({ ...event, rawPath: '/other' }))).toBeUndefined();
	const oauth = lambdaHandler((request) =>
		Effect.sync(() => {
			expect(request.headers.get('cookie')).toBe('before=1; after=2');
			expect(new URL(request.url).searchParams.get('state')).toBe('yes');
			const response = new Response(null, { status: 302, headers: { location: '/done' } });
			response.headers.append('set-cookie', 'one=1');
			response.headers.append('set-cookie', 'two=2');
			return response;
		}),
	);
	expect(
		await run(
			oauth({ ...event, rawQueryString: 'state=yes', headers: { cookie: 'before=1' }, cookies: ['after=2'] }),
		),
	).toMatchObject({ statusCode: 302, cookies: ['one=1', 'two=2'], headers: { location: '/done' } });
});
test('Node middleware passes misses to next without consuming the request body', async () => {
	const node = nodeHandler(webhooksHandler(hooks));
	const server = createServer((req, res) => {
		void run(
			node(req, res, () => {
				res.writeHead(404);
				req.pipe(res);
			}),
		).catch(() => res.destroy());
	});
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	try {
		const address = server.address();
		if (!address || typeof address === 'string') throw new Error('Expected TCP');
		const base = `http://127.0.0.1:${address.port}`;
		const input = { method: 'POST', headers, body: payload };
		const miss = await fetch(`${base}/other`, input);
		expect(miss.status).toBe(404);
		expect(await miss.text()).toBe(payload);
		const ok = await fetch(`${base}/api/github/webhooks`, input);
		expect(ok.status).toBe(200);
	} finally {
		server.closeAllConnections();
		server.close();
	}
});
