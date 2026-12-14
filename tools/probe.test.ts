import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Effect, Fiber, Stream } from 'effect';

import { openPulls } from './upstream-pulls.ts';

await test('upstream pull report traverses empty pages, stops at the limit and restarts cold', async () => {
	const seen: number[] = [];
	const pulls = openPulls('o', 'r', 2, {
		fetch: async (input: string, init: RequestInit) => {
			const url = new URL(input);
			assert.ok(init.signal instanceof AbortSignal);
			assert.equal(url.searchParams.get('per_page'), '2');
			const page = Number(url.searchParams.get('page') ?? 1);
			seen.push(page);
			assert.ok(page <= 2);
			url.searchParams.set('page', String(page + 1));
			return Response.json(page === 1 ? [] : [{ number: 1 }, { number: 2 }], {
				headers: { link: `<${url.href}>; rel="next"` },
			});
		},
	});
	const report = Stream.runCollect(pulls);
	assert.deepEqual(seen, []);
	for (let i = 0; i < 2; i++) {
		assert.deepEqual(
			(await Effect.runPromise(report)).map((pr) => pr.number),
			[1, 2],
		);
	}
	assert.deepEqual(seen, [1, 2, 1, 2]);
});

await test('interrupting the pull report aborts its in-flight page', { timeout: 5000 }, async () => {
	const entered = Promise.withResolvers<AbortSignal>();
	const pulls = openPulls('o', 'r', 10, {
		fetch: (_url: string, { signal }: RequestInit) => {
			assert.ok(signal);
			entered.resolve(signal);
			return new Promise((_resolve, reject) =>
				signal.addEventListener('abort', () => reject(signal.reason), { once: true }),
			);
		},
	});
	const fiber = Effect.runFork(Stream.runDrain(pulls));
	try {
		const signal = await entered.promise;
		assert.equal(signal.aborted, false);
		await Effect.runPromise(Fiber.interrupt(fiber));
		assert.equal(signal.aborted, true);
	} finally {
		await Effect.runPromise(Fiber.interrupt(fiber));
	}
});

await test('pull report CLI prints filtered items from mocked paginated responses', async () => {
	const child = Bun.spawn(
		[
			'bun',
			'--preload',
			fileURLToPath(new URL('./fixtures/pulls-fetch.ts', import.meta.url)),
			fileURLToPath(new URL('./upstream-pulls.ts', import.meta.url)),
			'example/project',
			'2',
		],
		{
			stdout: 'pipe',
			stderr: 'pipe',
		},
	);
	const [stdout, stderr, exitCode] = await Promise.all([
		new Response(child.stdout).text(),
		new Response(child.stderr).text(),
		child.exited,
	]);
	assert.equal(exitCode, 0, stderr);
	assert.equal(stdout, '#1\tFirst\thttps://example.test/1\n#2\tSecond\thttps://example.test/2\n');
});
