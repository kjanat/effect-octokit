globalThis.fetch = Object.assign(
	async (input: RequestInfo | URL) => {
		const url = new URL(input instanceof Request ? input.url : input);
		if (
			url.pathname !== '/repos/example/project/pulls' ||
			url.searchParams.get('state') !== 'open' ||
			url.searchParams.get('per_page') !== '2'
		) {
			throw new Error(`Unexpected request: ${url}`);
		}
		if (!url.searchParams.has('page')) {
			url.searchParams.set('page', '2');
			return Response.json([], { headers: { link: `<${url.href}>; rel="next"` } });
		}
		if (url.searchParams.get('page') !== '2') throw new Error(`Unexpected page: ${url}`);
		return Response.json([
			{ number: 1, title: 'First', html_url: 'https://example.test/1' },
			{ number: 2, title: 'Second', html_url: 'https://example.test/2' },
			{ number: 3, title: 'Extra', html_url: 'https://example.test/3' },
		]);
	},
	{ preconnect: globalThis.fetch.preconnect },
);
