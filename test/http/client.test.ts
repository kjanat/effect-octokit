import { expect, test } from 'bun:test';
import { inspect } from 'node:util';
import { Config, Effect, Exit, Fiber, Redacted, Stream, Tracer } from 'effect';
import { HttpClient, HttpClientResponse } from 'effect/http';
import { TestClock } from 'effect/testing';
import { GitHub, makeGitHub, safeDiagnostic } from '../../src/index.ts';
import { boundedErrorBody, scopedFetch, signedDownload } from '../../src/transport.ts';

const run = Effect.runPromise;
const repo = { owner: 'alice', repo: 'example' };
const upload = 'POST /repos/{owner}/{repo}/releases/{release_id}/assets';

test('token and configuration layers sign calls and retain version and header overrides', async () => {
	const fetch = async (url: string, init: RequestInit) =>
		Response.json({ url, headers: Object.fromEntries(new Headers(init.headers)) });
	const options = { fetch, userAgent: 'agent', apiVersion: 'version', headers: { accept: 'json' } };
	for (const layer of [
		GitHub.layerToken('secret', options),
		GitHub.layerConfig(Config.succeed(Redacted.make('secret')), options),
	]) {
		const result = await run(
			Effect.gen(function* () {
				const github = yield* GitHub;
				return yield* github.request('GET /repos/{owner}/{repo}/contents/{path}', {
					...repo,
					path: 'a/b #.md',
					ref: 'main',
					headers: { Accept: 'raw' },
				});
			}).pipe(Effect.provide(layer)),
		);
		expect(result.data).toMatchObject({
			url: 'https://api.github.com/repos/alice/example/contents/a/b%20%23.md?ref=main',
			headers: {
				authorization: 'Bearer secret',
				'user-agent': 'agent',
				'x-github-api-version': 'version',
				accept: 'raw',
			},
		});
	}
});

test('Effect HttpClient injection refreshes dynamic tokens on each execution', async () => {
	let sequence = 0;
	const http = HttpClient.make((request) =>
		Effect.succeed(HttpClientResponse.fromWeb(request, Response.json(request.headers.authorization))),
	);
	const values = await run(
		Effect.gen(function* () {
			const github = yield* GitHub;
			const request = github.request('GET /user');
			return [(yield* request).data, (yield* request).data];
		}).pipe(
			Effect.provide(GitHub.layerWithHttpClient({ token: Effect.sync(() => String(++sequence)) })),
			Effect.provideService(HttpClient.HttpClient, http),
		),
	);
	expect<unknown>(values).toEqual(['Bearer 1', 'Bearer 2']);
});

test('routes encode queries and references and preserve JSON body fields', async () => {
	const github = await run(
		makeGitHub({ fetch: async (url, init) => Response.json([url, await new Response(init.body).text()]) }),
	);
	expect(
		(await run(github.raw('GET /git/{ref}', { ref: 'heads/a b', query: { foo: ['a', 'b'] }, page: 1 }))).data,
	).toEqual(['https://api.github.com/git/heads/a%20b?foo%5B%5D=a&foo%5B%5D=b&page=1', '']);
	expect<unknown>(
		(await run(github.request('POST /repos/{owner}/{repo}/issues', { ...repo, title: 'new', body: 'text' })))
			.data,
	).toEqual(['https://api.github.com/repos/alice/example/issues', '{"title":"new","body":"text"}']);
	expect((await run(github.raw('POST /events', { data: 1, key: 'event' }))).data).toEqual([
		'https://api.github.com/events',
		'{"data":1,"key":"event"}',
	]);
	expect((await run(github.raw('POST /graphql', { data: { query: 'query' } }))).data).toEqual([
		'https://api.github.com/graphql',
		'{"query":"query"}',
	]);
	expect<unknown>(
		(await run(github.request('DELETE /repos/{owner}/{repo}/actions/caches', { ...repo, key: 'cache' })))
			.data,
	).toEqual(['https://api.github.com/repos/alice/example/actions/caches?key=cache', '']);
});

test('base URLs retain internal slashes and remove only trailing slashes', async () => {
	const slashes = '/'.repeat(100_000);
	const prefix = `https://enterprise.example${slashes}proxy/api/v3`;
	const github = await run(
		makeGitHub({ baseUrl: prefix + slashes, fetch: async (url) => Response.json(url) }),
	);
	expect(github.baseUrl).toBe(prefix);
	expect((await run(github.raw('GET /user'))).data).toBe(`${prefix}/user`);
});

test('cloud and Enterprise use separate upload, GraphQL and management paths', async () => {
	for (const [baseUrl, uploads] of [
		['https://api.github.com', 'https://uploads.github.com'],
		['https://enterprise.example/api/v3', 'https://enterprise.example/api/uploads'],
	]) {
		const github = await run(
			makeGitHub({
				baseUrl,
				fetch: async (url, init) => Response.json([url, await new Response(init.body).text()]),
			}),
		);
		expect(
			(
				await run(
					github.raw(upload, { ...repo, release_id: 42, name: 'test.bin', body: new Uint8Array([65]) }),
				)
			).data,
		).toEqual([`${uploads}/repos/alice/example/releases/42/assets?name=test.bin`, 'A']);
		if (baseUrl.includes('enterprise')) {
			expect((await run(github.raw('POST /graphql'))).data).toEqual([
				'https://enterprise.example/api/graphql',
				'',
			]);
			expect((await run(github.raw('GET /manage/v1/version'))).data).toEqual([
				'https://enterprise.example/manage/v1/version',
				'',
			]);
		}
	}
});

test('redirect following can be disabled for reads', async () => {
	const calls: string[] = [];
	const github = await run(
		makeGitHub({
			followRedirects: false,
			fetch: async (url) => {
				calls.push(url);
				return Response.redirect('https://cdn.example/archive');
			},
		}),
	);
	const failure = await run(Effect.flip(github.raw('GET /archive')));
	expect(failure.status).toBe(302);
	expect(calls).toEqual(['https://api.github.com/archive']);
});

test('error body limits retain complete JSON diagnostics and stop reading oversized responses', async () => {
	const encoder = new TextEncoder();
	let cancelled = false;
	const github = await run(
		makeGitHub({
			decodeErrorBody: boundedErrorBody({ maxBytes: 32, timeout: '2 seconds' }),
			fetch: async (url) =>
				url.endsWith('/small')
					? Response.json({ message: 'missing' }, { status: 404 })
					: new Response(
							new ReadableStream({
								start(controller) {
									controller.enqueue(encoder.encode('x'.repeat(100)));
								},
								cancel() {
									cancelled = true;
								},
							}),
							{ status: 502 },
						),
		}),
	);
	expect((await run(Effect.flip(github.raw('GET /small')))).data).toEqual({ message: 'missing' });
	expect((await run(Effect.flip(github.raw('GET /large')))).data).toBe('x'.repeat(32));
	expect(cancelled).toBe(true);
});

test('downloads follow redirects without credentials and reject arbitrary initial origins', async () => {
	const calls: unknown[] = [];
	const github = await run(
		makeGitHub({
			auth: 'secret',
			fetch: async (url, init) => {
				calls.push([url, new Headers(init.headers).get('authorization'), init.redirect]);
				return calls.length === 1
					? Response.redirect('https://cdn.example/archive?sig=ok')
					: new Response(new Uint8Array([42]), { headers: { 'content-type': 'application/octet-stream' } });
			},
		}),
	);
	const { data } = await run(github.raw<ArrayBuffer>('GET /archive'));
	expect(new Uint8Array(data)).toEqual(new Uint8Array([42]));
	await run(Effect.flip(github.raw('GET https://attacker.example/file')));
	expect(calls).toEqual([
		['https://api.github.com/archive', 'Bearer secret', 'manual'],
		['https://cdn.example/archive?sig=ok', null, 'manual'],
	]);
});

test('HTTP diagnostics redact payloads and transport errors', async () => {
	for (const fetch of [
		async () =>
			Response.json(
				{ secret: 'hidden' },
				{ status: 404, headers: { 'x-github-request-id': 'id', 'set-cookie': 'hidden' } },
			),
		async () => {
			throw new Error('hidden');
		},
	]) {
		const github = await run(makeGitHub({ auth: 'hidden', fetch }));
		const failure = await run(Effect.flip(github.raw('GET /hidden')));
		expect(JSON.stringify(failure)).not.toContain('hidden');
		expect(inspect(failure)).not.toContain('hidden');
		if (failure.status === 404) expect(safeDiagnostic(failure).requestId).toBe('id');
	}
});

test('throttling honors retry limits and never replays mutations', async () => {
	for (const [status, headers] of [
		[429, { 'retry-after': '0' }],
		[403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1', 'retry-after': '0' }],
		[503, { 'retry-after': '0' }],
	] as const) {
		let calls = 0;
		const github = await run(
			makeGitHub({
				retries: 2,
				fetch: async () => {
					calls++;
					return Response.json({}, { status, headers });
				},
			}),
		);
		const error = await run(Effect.flip(github.raw('GET /test')));
		expect(error.status).toBe(status);
		expect(calls).toBe(3);
		await run(Effect.flip(github.raw('POST /test')));
		expect(calls).toBe(4);
	}
	await run(Effect.flip(makeGitHub({ retries: Infinity })));
});

test('pagination is lazy and follows relative links through empty search pages', async () => {
	const calls: string[] = [];
	const github = await run(
		makeGitHub({
			fetch: async (url) => {
				calls.push(url);
				return url.includes('page=2')
					? Response.json({ items: [1, 2] })
					: Response.json({ items: [] }, { headers: { link: '<?page=2>; rel="next"' } });
			},
		}),
	);
	const stream = github.items('GET /search/issues', { q: 'repo:a/b' });
	expect(calls).toEqual([]);
	expect<unknown>(await run(Stream.runCollect(stream))).toEqual([1, 2]);
	expect(calls).toEqual([
		'https://api.github.com/search/issues?q=repo%3Aa%2Fb',
		'https://api.github.com/search/issues?page=2',
	]);
	await run(github.pages('GET /search/issues', { q: 'repo:a/b' }).pipe(Stream.take(1), Stream.runDrain));
	expect(calls).toHaveLength(3);
});

test('pagination rejects cycles and foreign destinations', async () => {
	for (const link of ['https://api.github.com/users', 'https://attacker.example/users']) {
		let calls = 0;
		const github = await run(
			makeGitHub({
				auth: 'secret',
				fetch: async () => {
					calls++;
					return Response.json([], { headers: { link: `<${link}>; rel="next"` } });
				},
			}),
		);
		await run(Effect.flip(Stream.runDrain(github.pages('GET /users'))));
		expect(calls).toBe(1);
	}
});

test('interrupting the request fiber aborts the HTTP exchange', async () => {
	const started = Promise.withResolvers<AbortSignal>();
	const github = await run(
		makeGitHub({
			fetch: (_, init) =>
				new Promise<Response>((_, reject) => {
					if (init.signal) {
						started.resolve(init.signal);
						init.signal.addEventListener('abort', () => reject(new Error('aborted')));
					}
				}),
		}),
	);
	const fiber = Effect.runFork(github.raw('GET /test'));
	const signal = await started.promise;
	await run(Fiber.interrupt(fiber));
	expect(signal.aborted).toBe(true);
});

test('failed spans preserve failure state and omit private HTTP information', async () => {
	const spans: Tracer.NativeSpan[] = [];
	const tracer = Tracer.make({
		span(options) {
			const span = new Tracer.NativeSpan(options);
			spans.push(span);
			return span;
		},
	});
	const github = await run(
		makeGitHub({
			auth: 'private',
			fetch: async () =>
				Response.json({ message: 'You have exceeded a secondary rate limit. private' }, { status: 403 }),
		}),
	);
	const failure = await run(
		Effect.flip(github.raw('GET /private')).pipe(Effect.provideService(Tracer.Tracer, tracer)),
	);
	expect(failure.retryable).toBe(true);
	expect(spans.map((span) => span.name)).toEqual(['GitHub.request', 'GitHub.attempt']);
	for (const { status } of spans) {
		expect(status._tag === 'Ended' && Exit.isFailure(status.exit)).toBe(true);
		expect(inspect(status, { depth: 20 })).not.toContain('private');
	}
});

test('comparison pagination keeps representation headers and selects commits over files', async () => {
	const accepts: (string | null)[] = [];
	const github = await run(
		makeGitHub({
			fetch: async (url, init) => {
				accepts.push(new Headers(init.headers).get('accept'));
				return Response.json({
					total_commits: 2,
					files: ['ignore'],
					commits: [new URL(url).searchParams.get('page') ?? '1'],
				});
			},
		}),
	);
	const values = await run(
		Stream.runCollect(
			github.items('GET /repos/{owner}/{repo}/compare/{basehead}', {
				...repo,
				basehead: 'base...main',
				per_page: 1,
				headers: { accept: 'custom' },
			}),
		),
	);
	expect<unknown>(values).toEqual(['1', '2']);
	expect(accepts).toEqual(['custom', 'custom']);
});

test('409 on the first commit page represents an empty repository and other conflicts fail', async () => {
	const github = await run(
		makeGitHub({
			fetch: async () => Response.json({ message: 'Git Repository is empty.' }, { status: 409 }),
		}),
	);
	expect(await run(Stream.runCollect(github.items('GET /repos/{owner}/{repo}/commits', repo)))).toEqual([]);
	expect((await run(Effect.flip(Stream.runDrain(github.pages('GET /users'))))).status).toBe(409);
});

test('body streams emit bytes and invalid JSON yields a typed failure', async () => {
	const github = await run(
		makeGitHub({
			fetch: async () => new Response('bad', { headers: { 'content-type': 'application/json' } }),
		}),
	);
	expect(await run(Stream.runCollect(github.bodyStream('GET /file')))).toEqual([
		new TextEncoder().encode('bad'),
	]);
	expect((await run(Effect.flip(github.raw('GET /file')))).message).toBe('Invalid GitHub response');
});

test('pacing is shared by reads and writes and interruption removes a queued write', async () => {
	const methods: string[] = [];
	await run(
		Effect.gen(function* () {
			const github = yield* makeGitHub({
				minRequestInterval: '1 second',
				fetch: async (_, init) => {
					methods.push(init.method ?? '');
					return Response.json({});
				},
			});
			yield* github.raw('GET /user');
			const write = yield* Effect.forkChild(github.raw('POST /comment'), { startImmediately: true });
			const read = yield* Effect.forkChild(github.raw('GET /events'), { startImmediately: true });
			yield* TestClock.adjust('500 millis');
			expect(methods).toEqual(['GET']);
			yield* Fiber.interrupt(write);
			yield* TestClock.adjust('500 millis');
			yield* Fiber.join(read);
			expect(methods).toEqual(['GET', 'GET']);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('GitHub text and successful empty replies decode according to their API types', async () => {
	const github = await run(
		makeGitHub({
			fetch: async (url) =>
				url.endsWith('octocat')
					? new Response('cat', { headers: { 'content-type': 'application/octocat-stream' } })
					: new Response(null, { status: 202 }),
		}),
	);
	expect((await run(github.request('GET /octocat'))).data).toBe('cat');
	expect((await run(github.raw('DELETE /installation'))).data).toBeUndefined();
});

test('variable renames and scalar label bodies use independent path and JSON parameters', async () => {
	const github = await run(
		makeGitHub({ fetch: async (url, init) => Response.json([url, await new Response(init.body).text()]) }),
	);
	expect<unknown>(
		(
			await run(
				github.request('PATCH /repos/{owner}/{repo}/actions/variables/{name}', {
					...repo,
					name: 'OLD',
					body: { name: 'NEW' },
				}),
			)
		).data,
	).toEqual(['https://api.github.com/repos/alice/example/actions/variables/OLD', '{"name":"NEW"}']);
	expect<unknown>(
		(
			await run(
				github.request('PUT /repos/{owner}/{repo}/issues/{issue_number}/labels', {
					...repo,
					issue_number: 1,
					body: 'bug',
				}),
			)
		).data,
	).toEqual(['https://api.github.com/repos/alice/example/issues/1/labels', '"bug"']);
});

test('commit references stay in a single segment while git reference paths expand', async () => {
	const github = await run(makeGitHub({ fetch: async (url) => Response.json(url) }));
	const ref = 'fix/statuses';
	expect<unknown>(
		(await run(github.request('GET /repos/{owner}/{repo}/commits/{ref}', { ...repo, ref }))).data,
	).toEqual('https://api.github.com/repos/alice/example/commits/fix%2Fstatuses');
	expect<unknown>(
		(await run(github.request('GET /repos/{owner}/{repo}/git/ref/{ref}', { ...repo, ref: `heads/${ref}` })))
			.data,
	).toEqual('https://api.github.com/repos/alice/example/git/ref/heads/fix/statuses');
});

test('redirect overrides stay local to reads and never enter the URL or body', async () => {
	const calls: string[] = [];
	const github = await run(
		makeGitHub({
			fetch: async (url, init) => {
				calls.push(url);
				if (init.method === 'POST') expect(init.body).toBeUndefined();
				return url.endsWith('/target') ? Response.json({}) : Response.redirect('https://cdn.example/target');
			},
		}),
	);
	const manual = { followRedirects: false };
	expect((await run(Effect.flip(github.raw('HEAD /file', {}, manual)))).status).toBe(302);
	expect((await run(Effect.flip(Stream.runDrain(github.bodyStream('GET /file', {}, manual))))).status).toBe(
		302,
	);
	expect((await run(Effect.flip(github.raw('POST /file', {}, { followRedirects: true })))).status).toBe(302);
	expect((await run(github.raw('GET /file'))).status).toBe(200);
	expect(calls).toEqual([...Array(4).fill('https://api.github.com/file'), 'https://cdn.example/target']);
});

test('manual redirects apply to subsequent pages too', async () => {
	const github = await run(
		makeGitHub({
			fetch: async (url) =>
				url.endsWith('/users')
					? Response.json([], { headers: { link: '<?page=2>; rel="next"' } })
					: url.endsWith('page=2')
						? Response.redirect('https://api.github.com/target')
						: Response.json([]),
		}),
	);
	const items = github.items('GET /users', {}, { followRedirects: false });
	expect((await run(Effect.flip(Stream.runDrain(items)))).status).toBe(302);
});

test('a stalled error stream times out and releases the reader without losing HTTP metadata', async () => {
	let cancelled = false;
	await run(
		Effect.gen(function* () {
			const github = yield* makeGitHub({
				decodeErrorBody: boundedErrorBody({ maxBytes: 64, timeout: '2 seconds' }),
				fetch: async () =>
					new Response(
						new ReadableStream<Uint8Array>({
							start(controller) {
								controller.enqueue(new Uint8Array([65]));
							},
							cancel() {
								cancelled = true;
							},
						}),
						{ status: 503, headers: { 'retry-after': '5' } },
					),
			});
			const fiber = yield* Effect.forkChild(Effect.flip(github.raw('GET /slow')), { startImmediately: true });
			yield* TestClock.adjust('1 second');
			expect(cancelled).toBe(false);
			yield* TestClock.adjust('1 second');
			const failure = yield* Fiber.join(fiber);
			expect(cancelled).toBe(true);
			expect(failure.status).toBe(503);
			expect(failure.retryAfterMs).toBe(5000);
			expect(failure.data).toBeUndefined();
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('zero bytes skips the diagnostic stream and leaves successful downloads intact', async () => {
	const github = await run(
		makeGitHub({
			decodeErrorBody: boundedErrorBody({ maxBytes: 0 }),
			fetch: async (url) =>
				url.endsWith('/ok')
					? new Response('complete')
					: new Response(new ReadableStream<Uint8Array>(), { status: 404 }),
		}),
	);
	const failure = await run(Effect.flip(github.raw('GET /missing')));
	expect(failure.status).toBe(404);
	expect(failure.data).toBeUndefined();
	expect((await run(github.raw('GET /ok'))).data).toBe('complete');
});

test('a numeric prefix stays text when the byte limit stops the reader', async () => {
	const github = await run(
		makeGitHub({
			decodeErrorBody: boundedErrorBody({ maxBytes: 3 }),
			fetch: async (url) =>
				new Response(url.endsWith('/number') ? '123456' : '404 Not Found', { status: 404 }),
		}),
	);
	expect((await run(Effect.flip(github.raw('GET /number')))).data).toBe('123');
	expect((await run(Effect.flip(github.raw('GET /text')))).data).toBe('404');
});

test('an exact byte boundary cancels a stalled diagnostic without probing for EOF', async () => {
	let cancelled = false;
	const github = await run(
		makeGitHub({
			decodeErrorBody: boundedErrorBody({ maxBytes: 3 }),
			fetch: async () =>
				new Response(
					new ReadableStream<Uint8Array>({
						start(controller) {
							controller.enqueue(new TextEncoder().encode('1'));
							controller.enqueue(new TextEncoder().encode('23'));
						},
						cancel() {
							cancelled = true;
						},
					}),
					{ status: 502 },
				),
		}),
	);
	expect((await run(Effect.flip(github.raw('GET /error')))).data).toBe('123');
	expect(cancelled).toBe(true);
});

test('byte and time limits start cancellation without waiting for it to settle', async () => {
	for (const capped of [true, false]) {
		let cancelled = false;
		const pending = Promise.withResolvers<void>();
		try {
			const github = await run(
				makeGitHub({
					decodeErrorBody: boundedErrorBody({ maxBytes: 3, timeout: capped ? undefined : '50 millis' }),
					fetch: async () =>
						new Response(
							new ReadableStream<Uint8Array>({
								start(controller) {
									controller.enqueue(new TextEncoder().encode(capped ? 'abcdef' : 'a'));
								},
								cancel() {
									cancelled = true;
									return pending.promise;
								},
							}),
							{ status: 503 },
						),
				}),
			);
			const failure = await run(Effect.flip(github.raw('GET /error')).pipe(Effect.timeout('1 second')));
			expect(cancelled).toBe(true);
			expect(failure.status).toBe(503);
			expect(failure.data).toBe(capped ? 'abc' : undefined);
		} finally {
			pending.resolve();
		}
	}
}, 2500);

test.each([200, 503])(
	'scope closure rejects a partial HTTP %i body and releases its reader',
	async (status) => {
		const reading = Promise.withResolvers<void>();
		let result: Promise<string> | undefined;
		let cancelled = false;
		const source = new ReadableStream<Uint8Array>(
			{
				start(controller) {
					controller.enqueue(new TextEncoder().encode('partial'));
				},
				pull() {
					reading.resolve();
				},
				cancel() {
					cancelled = true;
				},
			},
			{ highWaterMark: 0 },
		);
		await run(
			Effect.scoped(
				Effect.gen(function* () {
					const fetch = yield* scopedFetch(async () => new Response(source, { status }), 20000);
					const response = yield* Effect.promise(() => fetch('https://api.github.com', {}));
					expect(response.status).toBe(status);
					result = response.text();
					yield* Effect.promise(() => reading.promise);
				}),
			),
		);
		expect(await result?.catch((error: unknown) => error)).toHaveProperty('name', 'AbortError');
		expect(cancelled).toBe(true);
		expect(source.locked).toBe(false);
	},
);

test('release uploads pass the original Blob and its exact byte length', async () => {
	const body = new Blob(['déjà']);
	const github = await run(
		makeGitHub({
			fetch: async (_, init) => {
				expect(init.body).toBe(body);
				expect(new Headers(init.headers).get('content-length')).toBe(String(body.size));
				return Response.json({ id: 42 });
			},
		}),
	);
	await run(github.request(upload, { ...repo, release_id: 42, name: 'demo', body }));
});

test('signed downloads only contact HTTPS storage directly, without API headers', async () => {
	let requests = 0;
	const fetch = async (_: string, init: RequestInit) => {
		requests++;
		expect(init.redirect).toBe('error');
		expect(init.headers).toBeUndefined();
		return new Response('asset');
	};
	for (const url of ['http://storage.test', 'https://user@storage.test']) {
		expect(await run(Effect.scoped(Effect.flip(signedDownload(fetch, url))))).toMatchObject({
			_tag: 'GitHubError',
		});
	}
	await run(Effect.scoped(signedDownload(fetch, 'https://storage.test/file')));
	expect(requests).toBe(1);
});

for (const status of [200, 503])
	for (const stream of [false, true]) {
		test(`interrupting public HTTP ${status} releases the reader (stream=${stream})`, async () => {
			const reading = Promise.withResolvers<void>();
			let cancelled = false;
			let pulls = 0;
			const source = new ReadableStream<Uint8Array>(
				{
					pull(c) {
						if (++pulls === 1) c.enqueue(new Uint8Array([65]));
						else reading.resolve();
					},
					cancel() {
						cancelled = true;
						return new Promise<void>(() => {});
					},
				},
				{ highWaterMark: 0 },
			);
			const github = await run(makeGitHub({ fetch: async () => new Response(source, { status }) }));
			const controller = new AbortController();
			const task = Effect.runPromiseExit(
				stream
					? Stream.runDrain(github.bodyStream('GET /user'))
					: github.raw('GET /user').pipe(Effect.asVoid),
				{ signal: controller.signal },
			);
			await reading.promise;
			controller.abort();
			expect((await task)._tag).toBe('Failure');
			expect(cancelled).toBe(true);
			expect(source.locked).toBe(false);
		});
	}

test('closed fetch rejects new requests and cancels late responses even without a body', async () => {
	for (const status of [200, 204]) {
		let calls = 0;
		let cancelled = false;
		const late = Promise.withResolvers<Response>();
		const { fetch, pending } = await run(
			Effect.scoped(
				Effect.gen(function* () {
					const fetch = yield* scopedFetch(async () => {
						calls++;
						return late.promise;
					}, 10000);
					return { fetch, pending: fetch('https://example.org', {}).catch((e: unknown) => e) };
				}),
			),
		);
		expect(await pending).toHaveProperty('name', 'AbortError');
		expect(await fetch('https://example.org', {}).catch((e: unknown) => e)).toHaveProperty(
			'name',
			'AbortError',
		);
		expect(calls).toBe(1);
		late.resolve(
			new Response(
				status === 204
					? null
					: new ReadableStream({
							cancel() {
								cancelled = true;
							},
						}),
				{ status },
			),
		);
		await Bun.sleep(0);
		expect(cancelled).toBe(status === 200);
	}
});

test('manual redirects finish at headers and preserve the final URL', async () => {
	let calls = 0;
	const server = Bun.serve({
		hostname: '127.0.0.1',
		port: 0,
		fetch() {
			calls++;
			return new Response(
				new ReadableStream({
					start(c) {
						c.enqueue(new Uint8Array([65]));
					},
				}),
				{ status: 302, headers: { location: '/next' } },
			);
		},
	});
	try {
		const client = await run(
			makeGitHub({
				fetch: async (_, init) => fetch(server.url, init),
				followRedirects: false,
				afterResponse: (response) =>
					Effect.sync(() => {
						expect(response.status).toBe(302);
						expect(response.headers.location).toBe('/next');
					}),
			}),
		);
		const error = await run(Effect.flip(client.raw('GET /user')).pipe(Effect.timeout('2 seconds')));
		expect(error.status).toBe(302);
		expect(error.headers?.location).toBe('/next');
		expect(calls).toBe(1);
	} finally {
		await server.stop(true);
	}
});

test('a consumed diagnostic retains the HTTP failure and rate limit headers', async () => {
	const client = await run(
		makeGitHub({
			fetch: async () => new Response('busy', { status: 403, headers: { 'retry-after': '2' } }),
			afterResponse: (r) => r.text.pipe(Effect.ignore),
			decodeErrorBody: boundedErrorBody({ maxBytes: 30 }),
		}),
	);
	const error = await run(Effect.flip(client.raw('GET /user')));
	expect(error.status).toBe(403);
	expect(error.retryAfterMs).toBe(2000);
});

test('decorated bounded decoders preserve a throttling message before an incomplete escape', async () => {
	const prefix = String.raw`{"message":"secondary rate \u006cimit \u02`;
	const decode = boundedErrorBody({ maxBytes: prefix.length });
	const client = await run(
		makeGitHub({
			fetch: async () => new Response(`${prefix}00"}`, { status: 403 }),
			decodeErrorBody: (r) => decode(r),
		}),
	);
	const error = await run(Effect.flip(client.raw('GET /user')));
	expect(error.data).toBe(prefix);
	expect(error.isRetryable).toBe(true);
});

test('caller abort and deadline stop an uncooperative fetch before headers', async () => {
	for (const caller of [true, false]) {
		const controller = new AbortController();
		await run(
			Effect.scoped(
				Effect.gen(function* () {
					const request = yield* scopedFetch(() => new Promise<Response>(() => {}), caller ? 10000 : 15);
					const pending = request('https://example.org', { signal: controller.signal });
					if (caller) controller.abort();
					const error = yield* Effect.promise(() => pending.catch((e: unknown) => e));
					expect(error).toHaveProperty('name', caller ? 'AbortError' : 'TimeoutError');
				}),
			),
		);
	}
});

test('scoped response preserves metadata and immutable headers after scope closure', async () => {
	const original = Response.redirect('https://example.org');
	const response = await run(
		Effect.scoped(
			Effect.gen(function* () {
				const request = yield* scopedFetch(async () => original, 2000);
				return yield* Effect.promise(() => request('https://example.org', {}));
			}),
		),
	);
	expect(response.headers).toBe(original.headers);
	expect(response.type).toBe(original.type);
	expect(response.url).toBe(original.url);
});

test('a synchronous abort and throw settles both fetch paths', async () => {
	const controller = new AbortController();
	await run(
		Effect.scoped(
			Effect.gen(function* () {
				const request = yield* scopedFetch(() => {
					controller.abort();
					throw new Error('adapter failed');
				});
				const failure = yield* Effect.promise(() =>
					request('https://example.org', { signal: controller.signal }).catch((error: unknown) => error),
				);
				expect(failure).toBeInstanceOf(Error);
			}),
		),
	);
	// Bun fails the test on any unhandled rejection in the following turn.
	await Bun.sleep(0);
});

test('a decorated decoder classifies an incomplete 403 at EOF and at the cap', async () => {
	const prefix = '{"message":"secondary rate limit","other":';
	for (const maxBytes of [prefix.length, prefix.length + 1]) {
		const decode = boundedErrorBody({ maxBytes });
		const client = await run(
			makeGitHub({
				fetch: async () => new Response(prefix, { status: 403 }),
				decodeErrorBody: (r) => decode(r),
			}),
		);
		const error = await run(Effect.flip(client.raw('GET /user')));
		expect(error.kind).toBe('SecondaryRateLimit');
		expect(error.data).toBe(prefix);
	}
});

test('a body-bearing fetch preserves the original headers and scope cancellation on reads', async () => {
	const server = Bun.serve({
		hostname: '127.0.0.1',
		port: 0,
		fetch: () => new Response('text', { headers: { 'x-test': 'value' } }),
	});
	try {
		const original = await fetch(server.url);
		const response = await run(
			Effect.scoped(
				Effect.gen(function* () {
					const request = yield* scopedFetch(async () => original);
					return yield* Effect.promise(() => request(server.url.href, {}));
				}),
			),
		);
		expect(response).not.toBe(original);
		expect(response.url).toBe(server.url.href);
		expect(response.type).toBe(original.type);
		expect(response.headers.get('x-test')).toBe('value');
		expect(response.headers).toBe(original.headers);
		expect(await response.text().catch((error: unknown) => error)).toMatchObject({ name: 'AbortError' });
		expect(original.body?.locked).toBe(false);
	} finally {
		await server.stop(true);
	}
});
