import assert from 'node:assert/strict';

// Preloaded only by check-examples.ts, in a fresh process for each example.
globalThis.fetch = new Proxy(globalThis.fetch, {
	apply(_fetch, _receiver, [input, init]: Parameters<typeof fetch>) {
		const url = new URL(input instanceof Request ? input.url : input);
		assert.equal(url.origin, 'https://api.github.com');
		assert.ok((init?.signal ?? (input instanceof Request ? input.signal : undefined)) instanceof AbortSignal);
		const headers = new Headers({ 'content-type': 'application/json' });
		if (url.pathname === '/repos/Effect-TS/effect/pulls') {
			const page = Number(url.searchParams.get('page') ?? 1);
			assert.ok(page <= 2, 'The example requested an extra page');
			assert.equal(url.searchParams.get('per_page'), '5');
			const items = Array.from({ length: 5 }, (_, i) => ({ title: `page-${page}-item-${i + 1}` }));
			url.searchParams.set('page', String(page + 1));
			headers.set('link', `<${url.href}>; rel="next"`);
			return Promise.resolve(
				Object.defineProperty(Response.json(items, { headers }), 'url', {
					value: input instanceof Request ? input.url : new URL(input).href,
				}),
			);
		}
		assert.equal(url.pathname, '/repos/Effect-TS/effect');
		const status = Number(process.env.EXAMPLE_STATUS);
		return Promise.resolve(
			Response.json(status === 404 ? { message: 'Not Found' } : { full_name: 'Effect-TS/effect' }, {
				status,
				headers,
			}),
		);
	},
});
