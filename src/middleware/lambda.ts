import { Effect } from 'effect';
import type { WebHandler } from './web.ts';
export interface GatewayEvent {
	readonly rawPath: string;
	readonly rawQueryString?: string;
	readonly headers: Record<string, string | undefined>;
	readonly requestContext: { readonly http: { readonly method: string }; readonly domainName?: string };
	readonly body?: string;
	readonly cookies?: readonly string[];
	readonly isBase64Encoded?: boolean;
}
function requestFromEvent(event: GatewayEvent) {
	const headers = new Headers();
	for (const [name, value] of Object.entries(event.headers))
		if (value !== undefined) headers.set(name, value);
	if (event.cookies?.length)
		headers.set('cookie', [headers.get('cookie'), ...event.cookies].filter(Boolean).join('; '));
	const domain = event.requestContext.domainName ?? headers.get('host') ?? 'localhost';
	const url = new URL(`https://${domain}`);
	url.pathname = event.rawPath;
	url.search = event.rawQueryString ?? '';
	const body =
		event.isBase64Encoded && event.body !== undefined
			? Uint8Array.from(atob(event.body), (c) => c.charCodeAt(0))
			: event.body;
	return new Request(url, { headers, method: event.requestContext.http.method, body });
}
const badRequest = () => ({ statusCode: 400, headers: {}, cookies: [], body: '' });
export function lambdaHandler<E, R>(handler: WebHandler<E, R>) {
	return Effect.fn('GitHub.lambdaHandler')(function* (event: GatewayEvent) {
		const request = yield* Effect.try({ try: () => requestFromEvent(event), catch: badRequest }).pipe(
			Effect.catch((error) => Effect.succeed(error)),
		);
		if (!(request instanceof Request)) return request;
		const response = yield* handler(request);
		if (!response) return;
		const headers = Object.fromEntries(response.headers);
		delete headers['set-cookie'];
		return yield* Effect.tryPromise({
			try: async () => ({
				statusCode: response.status,
				headers,
				cookies: response.headers.getSetCookie(),
				body: await response.text(),
			}),
			catch: () => ({ statusCode: 500, headers: {}, cookies: [], body: '' }),
		}).pipe(Effect.catch((error) => Effect.succeed(error)));
	});
}
