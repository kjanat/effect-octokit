import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createInterface } from 'node:readline';
import { text } from 'node:stream/consumers';

const jwks = createServer();
jwks.listen(0, '127.0.0.1');
await once(jwks, 'listening');
const address = jwks.address();
assert(address && typeof address !== 'string');
const worker = spawn(
	'workerd',
	['serve', 'test/host/overlap.capnp', '--external-addr', `jwks=127.0.0.1:${address.port}`, '--control-fd=1'],
	{ stdio: ['ignore', 'pipe', 'inherit'] },
);
const lines = createInterface({ input: worker.stdout });
try {
	const [line] = await once(lines, 'line', { signal: AbortSignal.timeout(5000) });
	const { port } = JSON.parse(line);
	for (const phase of ['cold', 'refresh']) {
		const started = Promise.withResolvers<void>();
		const joined = Promise.withResolvers<void>();
		const disconnected = Promise.withResolvers<void>();
		const release = Promise.withResolvers<void>();
		let delayed = 0;
		jwks.on('request', async (request, response) => {
			const body = await text(request);
			if (request.url === '/disconnected') disconnected.resolve();
			if (request.url === '/join') joined.resolve();
			if (request.url === '/delay') {
				delayed++;
				started.resolve();
				await release.promise;
			}
			response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'max-age=1' });
			response.end(body);
		});
		const url = `http://127.0.0.1:${port}/${phase}`;
		const disconnect = new AbortController();
		const timeout = AbortSignal.timeout(10000);
		const first = fetch(url, { signal: AbortSignal.any([disconnect.signal, timeout]) });
		try {
			await Promise.race([started.promise, first.then(() => assert.fail('missing first refresh'))]);
			const second = fetch(url, { signal: timeout, headers: { second: 'yes' } });
			await Promise.race([joined.promise, second.then(() => assert.fail('second request did not join'))]);
			disconnect.abort();
			await assert.rejects(first, { name: 'AbortError' });
			await Promise.race([disconnected.promise, second.then(() => assert.fail('missing disconnect'))]);
			release.resolve();
			assert.equal(await (await second).text(), 'verified');
			assert.equal(delayed, 1);
			console.log(`${phase}: second request verified after first disconnected`);
		} finally {
			release.resolve();
			jwks.removeAllListeners('request');
		}
	}
} finally {
	lines.close();
	worker.kill();
	jwks.closeAllConnections();
	jwks.close();
}
