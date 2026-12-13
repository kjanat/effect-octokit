import type { Duration, Scope } from 'effect';
import { Effect, Fiber, Option } from 'effect';
import type { Webhooks } from '../webhooks.ts';

export type WebHandler<E = never, R = never> = (
	request: Request,
) => Effect.Effect<Response | undefined, E, R>;
export interface WebhookHandlerOptions {
	readonly path?: string;
	readonly maxBytes?: number;
	/** The caller owns the background work and must keep this scope open. */
	readonly acknowledgeAfter?: { readonly duration: Duration.Input; readonly scope: Scope.Scope };
}
const response = (status: number) => new Response(null, { status });
const readBody = Effect.fnUntraced(function* (request: Request, limit: number) {
	if (request.bodyUsed || !request.body) return yield* Effect.fail(response(400));
	if (Number(request.headers.get('content-length')) > limit) return yield* Effect.fail(response(413));
	const stream = request.body;
	return yield* Effect.acquireUseRelease(
		Effect.try({ try: () => stream.getReader(), catch: () => response(400) }),
		(reader) =>
			Effect.gen(function* () {
				const chunks: Uint8Array[] = [];
				let total = 0;
				while (true) {
					const chunk = yield* Effect.tryPromise({ try: () => reader.read(), catch: () => response(400) });
					if (chunk.done) break;
					total += chunk.value.byteLength;
					if (total > limit) return yield* Effect.fail(response(413));
					chunks.push(chunk.value);
				}
				const body = new Uint8Array(total);
				let offset = 0;
				for (const chunk of chunks) {
					body.set(chunk, offset);
					offset += chunk.byteLength;
				}
				return body;
			}),
		(reader) =>
			Effect.sync(() => {
				void reader.cancel().catch(() => undefined);
				reader.releaseLock();
			}),
	);
});
export function webhooksHandler<Validated extends boolean>(
	webhooks: Webhooks<Validated>,
	options: WebhookHandlerOptions = {},
): WebHandler {
	const path = options.path ?? '/api/github/webhooks';
	const limit = options.maxBytes ?? 25 * 1024 * 1024;
	return (request) =>
		Effect.gen(function* () {
			if (new URL(request.url).pathname !== path) return;
			if (request.method !== 'POST') return response(405);
			const name = request.headers.get('x-github-event');
			const id = request.headers.get('x-github-delivery');
			const signature = request.headers.get('x-hub-signature-256');
			if (!name || !id) return response(400);
			if (!signature) return response(401);
			const contentType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
			const formEncoded = contentType === 'application/x-www-form-urlencoded';
			if (contentType !== 'application/json' && !formEncoded) return response(415);
			const payload = yield* readBody(request, limit);
			const event = yield* webhooks
				.verifyAndParse({ id, name, signature, payload, formEncoded })
				.pipe(Effect.mapError((error) => response(error.reason === 'InvalidSignature' ? 401 : 400)));
			const dispatch = webhooks
				.receive(event)
				.pipe(Effect.match({ onSuccess: () => response(200), onFailure: () => response(500) }));
			if (!options.acknowledgeAfter) return yield* dispatch;
			const { duration, scope } = options.acknowledgeAfter;
			const fiber = yield* Effect.forkIn(dispatch, scope);
			const result = yield* Fiber.join(fiber).pipe(Effect.timeoutOption(duration));
			return Option.getOrElse(result, () => response(202));
		}).pipe(Effect.catch((error) => Effect.succeed(error)));
}
