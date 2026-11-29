import { makeGitHub } from '@kjanat/effect-octokit';
import { makeOAuthWebHandler } from '@kjanat/effect-octokit/middleware/web';
import { makeOAuthApp } from '@kjanat/effect-octokit/oauth';
import { Effect } from 'effect';

async function smoke() {
	let calls = 0;
	const client = await Effect.runPromise(
		makeGitHub({
			request: {
				fetch: async () => {
					calls++;
					return new Response('{"id":42}', {
						headers: { 'content-type': 'application/json', 'x-test': 'yes' },
					});
				},
			},
		}),
	);
	const request = client.request('GET /repos/{owner}/{repo}', {
		owner: 'example',
		repo: 'project',
	});
	if (calls !== 0) throw new Error('request is not lazy');
	const result = await Effect.runPromise(request);
	if (
		Number(calls) !== 1 ||
		result.status !== 200 ||
		result.data.id !== 42 ||
		result.headers['x-test'] !== 'yes'
	) {
		throw new Error('request result mismatch');
	}
	const app = await Effect.runPromise(makeOAuthApp({ clientId: 'client', clientSecret: 'secret' }));
	const handler = await Effect.runPromise(makeOAuthWebHandler(app, { pathPrefix: '/custom' }));
	const response = await Effect.runPromise(
		handler(new Request('https://example.test/custom/login?state=smoke')),
	);
	if (
		response?.status !== 302 ||
		new URL(response.headers.get('location') ?? '').searchParams.get('state') !== 'smoke'
	) {
		throw new Error('redirect mismatch');
	}
	if ((await Effect.runPromise(handler(new Request('https://example.test/other/login')))) !== undefined) {
		throw new Error('miss mismatch');
	}
	return 'core request and web middleware passed';
}

async function runWorker() {
	const worker = new Worker(new URL('./bundle.mjs', import.meta.url), { type: 'module' });
	try {
		return await new Promise<string>((resolve, reject) => {
			worker.onmessage = (event) =>
				event.data.ok ? resolve(event.data.message) : reject(new Error(event.data.message));
			worker.onerror = (event) => reject(new Error(event.message));
		});
	} finally {
		worker.terminate();
	}
}

if (typeof self !== 'undefined' && self.constructor.name === 'DedicatedWorkerGlobalScope') {
	try {
		self.postMessage({ ok: true, message: await smoke() });
	} catch (error) {
		self.postMessage({ ok: false, message: String(error) });
	}
} else if (typeof document !== 'undefined') {
	try {
		const main = await smoke();
		const worker = await runWorker();
		await fetch('/result', { method: 'POST', body: JSON.stringify({ ok: true, main, worker }) });
	} catch (error) {
		await fetch('/result', { method: 'POST', body: JSON.stringify({ ok: false, message: String(error) }) });
	}
} else {
	console.log(`main: ${await smoke()}`);
	console.log(`worker: ${await runWorker()}`);
}
