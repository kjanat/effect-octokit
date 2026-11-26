import type { createAWSLambdaAPIGatewayV2Handler } from '@octokit/oauth-app';

type Event = Parameters<ReturnType<typeof createAWSLambdaAPIGatewayV2Handler>>[0];

export function normalizeEvent(event: Event): Event {
	let body = event.body;
	if (event.isBase64Encoded && body !== undefined) {
		try {
			const bytes = Uint8Array.from(atob(body), (character) => character.charCodeAt(0));
			body = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
		} catch {
			body = '!';
		}
	}
	const cookies = event.cookies?.join('; ');
	if (!cookies && !event.isBase64Encoded) return event;
	const headers = { ...event.headers };
	if (cookies) {
		const key = Object.keys(headers).find((name) => name.toLowerCase() === 'cookie') ?? 'cookie';
		headers[key] = [headers[key], cookies].filter(Boolean).join('; ');
	}
	return { ...event, body, headers, cookies: undefined, isBase64Encoded: false };
}
