import type { IncomingMessage, ServerResponse } from 'node:http';
import { Data, Effect } from 'effect';
import type { WebHandler } from './web.ts';

export class NodeResponseError extends Data.TaggedError('NodeResponseError')<{ cause: unknown }> {}
function toRequest(req: IncomingMessage) {
	const headers = new Headers();
	for (const [name, value] of Object.entries(req.headers))
		if (value !== undefined) headers.set(name, typeof value === 'string' ? value : value.join(', '));
	const method = req.method ?? 'GET';
	const iterator = req.iterator({ destroyOnReturn: false });
	const body =
		method === 'GET' || method === 'HEAD'
			? undefined
			: new ReadableStream<Uint8Array>(
					{
						async pull(controller) {
							const chunk = await iterator.next();
							if (chunk.done) controller.close();
							else controller.enqueue(chunk.value);
						},
						async cancel() {
							await iterator.return?.();
						},
					},
					{ highWaterMark: 0 },
				);
	const init: RequestInit & { duplex: 'half' } = { method, headers, body, duplex: 'half' };
	return new Request(`http://${headers.get('host') ?? 'localhost'}${req.url ?? '/'}`, init);
}
export function nodeHandler<E, R>(handler: WebHandler<E, R>) {
	return Effect.fn('GitHub.nodeHandler')(function* (
		req: IncomingMessage,
		res: ServerResponse,
		next?: () => void,
	) {
		const request = yield* Effect.try({
			try: () => toRequest(req),
			catch: () => new Response(null, { status: 400 }),
		}).pipe(Effect.catch((error) => Effect.succeed(error)));
		const response = request instanceof Request ? yield* handler(request) : request;
		return yield* Effect.tryPromise({
			try: async () => {
				if (!response) {
					next?.();
					return false;
				}
				const headers: Record<string, string | string[]> = Object.fromEntries(response.headers);
				const cookies = response.headers.getSetCookie();
				if (cookies.length) headers['set-cookie'] = cookies;
				const data = await response.arrayBuffer();
				res.writeHead(response.status, headers);
				res.end(new Uint8Array(data));
				return true;
			},
			catch: (cause) => new NodeResponseError({ cause }),
		});
	});
}
