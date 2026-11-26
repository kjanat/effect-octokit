export const requestUrl = (input: RequestInfo | URL) => new URL(input instanceof Request ? input.url : input);

export function bodyText(body: BodyInit | null | undefined): string {
	if (typeof body !== 'string') throw new TypeError('Expected a text request body');
	return body;
}
