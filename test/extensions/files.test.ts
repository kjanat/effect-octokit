import { expect, test } from 'bun:test';
import { Effect, Tracer } from 'effect';
import { Base64 } from 'effect/encoding';
import { HttpClientRequest } from 'effect/http';
import { updateTextFile } from '../../src/files.ts';
import { GitHub } from '../../src/index.ts';

const target = { owner: 'a', repo: 'b', path: 'docs/é file', message: 'update', branch: 'feature' };
const file = { type: 'file', content: 'aGVs\nbG8=', sha: 'abc', encoding: 'base64' };

test('a cold file update uses Effect hooks and spans and preserves path segments, ref, SHA and UTF-8', async () => {
	const events: string[] = [];
	const spans: Tracer.NativeSpan[] = [];
	const tracer = Tracer.make({
		span(options) {
			const span = new Tracer.NativeSpan(options);
			spans.push(span);
			return span;
		},
	});
	const program = updateTextFile({
		...target,
		content: ({ content }) => Effect.succeed(`${content} 👋`),
	}).pipe(
		Effect.provide(
			GitHub.layer({
				beforeRequest: (request) =>
					Effect.sync(() => {
						events.push('before');
						return HttpClientRequest.setHeader(request, 'x-hook', 'yes');
					}),
				afterResponse: (response) =>
					Effect.sync(() => {
						events.push(String(response.status));
					}),
				fetch: async (url, init) => {
					expect(new Headers(init.headers).get('x-hook')).toBe('yes');
					const parsed = new URL(url);
					expect(parsed.pathname).toBe('/repos/a/b/contents/docs/%C3%A9%20file');
					if (init.method === 'GET') {
						expect(parsed.searchParams.get('ref')).toBe('feature');
						return Response.json(file);
					}
					expect(init.method).toBe('PUT');
					expect(await new Response(init.body).json()).toEqual({
						sha: 'abc',
						message: 'update',
						branch: 'feature',
						content: Base64.encode('hello 👋'),
					});
					return Response.json({ commit: { sha: 'def' } });
				},
			}),
		),
		Effect.provideService(Tracer.Tracer, tracer),
	);
	expect(events).toEqual([]);
	expect(await Effect.runPromise(program)).toMatchObject({ updated: true, deleted: false });
	expect(events).toEqual(['before', '200', 'before', '200']);
	expect(spans.filter((span) => span.name === 'GitHub.request')).toHaveLength(2);
	expect(spans.filter((span) => span.name === 'GitHub.attempt')).toHaveLength(2);
});

test.each([
	[404, 'hello', 'PUT'],
	[404, null, undefined],
	[200, 'hello', undefined],
	[200, null, 'DELETE'],
] as const)('file state %s with content %s', async (status, content, method) => {
	const calls: string[] = [];
	const result = await Effect.runPromise(
		updateTextFile({ ...target, content }).pipe(
			Effect.provide(
				GitHub.layer({
					fetch: async (_, init) => {
						calls.push(String(init.method));
						if (init.method === 'GET') return Response.json(file, { status });
						const body = await new Response(init.body).json();
						expect(body).toEqual({
							message: 'update',
							branch: 'feature',
							...(method === 'PUT' ? { content: 'aGVsbG8=' } : { sha: 'abc' }),
						});
						return Response.json({});
					},
				}),
			),
		),
	);
	expect(calls).toEqual(method ? ['GET', method] : ['GET']);
	expect(result.updated).toBe(Boolean(method));
	expect(result.deleted).toBe(method === 'DELETE');
});

test('failed edits and invalid contents never overwrite a file', async () => {
	let writes = 0;
	for (const body of [file, [], { ...file, encoding: 'none' }, { ...file, content: '/w==' }]) {
		const error = await Effect.runPromise(
			updateTextFile({ ...target, content: () => Effect.fail('declined') }).pipe(
				Effect.provide(
					GitHub.layer({
						fetch: async (_, init) => {
							if (init.method !== 'GET') writes++;
							return Response.json(body);
						},
					}),
				),
				Effect.flip,
			),
		);
		if (body === file) expect(error).toBe('declined');
		else expect(error).toMatchObject({ _tag: 'GitHubError' });
	}
	expect(writes).toBe(0);
});
