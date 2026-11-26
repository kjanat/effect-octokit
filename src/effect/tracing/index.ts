import type { RequestRequestOptions } from '@octokit/types';
import type { Tracer } from 'effect';
import { Effect, Exit } from 'effect';
import type { Request } from '../../octokit/client/index.ts';

type Family = 'request' | 'rest' | 'graphql';
type Fetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

// End spans with an empty exit so tracers never receive response data or errors.
function safeSpan<A, E, R>(
	name: string,
	options: Tracer.SpanOptions,
	use: (span: Tracer.Span) => Effect.Effect<A, E, R>,
): Effect.Effect<A, E, R> {
	return Effect.clockWith((clock) =>
		Effect.acquireUseRelease(
			Effect.makeSpan(name, options),
			(span) => Effect.withParentSpan(use(span), span),
			(span) => Effect.sync(() => span.end(clock.currentTimeNanosUnsafe(), Exit.succeed(undefined))),
		),
	);
}

/** Trace one operation. Pass the supplied request options to that operation. */
export function traceRequest<A, E, R>(
	client: { readonly request: Pick<Request, 'endpoint'> },
	family: Family,
	run: (request: RequestRequestOptions) => Effect.Effect<A, E, R>,
	options: RequestRequestOptions = {},
): Effect.Effect<A, E, R> {
	return safeSpan(
		'octokit.operation',
		{
			attributes: { family: family === 'rest' || family === 'graphql' ? family : 'request' },
		},
		(span) =>
			Effect.gen(function* () {
				const context = yield* Effect.context<never>();
				const underlying: Fetch =
					options.fetch ?? client.request.endpoint.DEFAULTS.request?.fetch ?? globalThis.fetch;
				let attempts = 0;
				const fetch: Fetch = async (input, init) => {
					const result = await Effect.runPromiseWith(context)(
						safeSpan(
							'octokit.http.attempt',
							{ kind: 'client', attributes: { attempt: ++attempts } },
							(attempt) =>
								Effect.gen(function* () {
									const outcome = yield* Effect.promise(async () => {
										try {
											return { ok: true as const, value: await underlying(input, init) };
										} catch (error) {
											return { ok: false as const, error };
										}
									});
									if (outcome.ok) attempt.attribute('http.status_code', outcome.value.status);
									attempt.attribute(
										'outcome',
										outcome.ok
											? outcome.value.status < 400
												? 'success'
												: 'failure'
											: init?.signal?.aborted
												? 'aborted'
												: 'failure',
									);
									return outcome;
								}),
						),
					);
					if (!result.ok) throw result.error;
					return result.value;
				};
				return yield* Effect.suspend(() => run({ ...options, fetch })).pipe(
					Effect.onExit((outcome) =>
						Effect.sync(() => {
							span.attribute(
								'outcome',
								Exit.isSuccess(outcome) ? 'success' : Exit.hasInterrupts(outcome) ? 'interrupted' : 'failure',
							);
							span.attribute('attempts', attempts);
						}),
					),
				);
			}),
	);
}
