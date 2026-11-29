import { makeGitHub } from '@kjanat/effect-octokit';
import { Effect } from 'effect';

const [ghesInput, lambdaInput] = process.argv.slice(2);
if (!ghesInput || !lambdaInput || process.argv.length !== 4) {
	throw new Error('Usage: bun test/host/live.ts <ghes-api-base-url> <lambda-oauth-login-url>');
}
function endpoint(input: string) {
	const url = new URL(input);
	if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
		throw new Error('Endpoints must be HTTPS URLs without credentials, query, or fragment');
	}
	return url;
}
const ghes = endpoint(ghesInput);
const lambda = endpoint(lambdaInput);
const token = process.env.GHES_TOKEN;
if (!token) throw new Error('GHES_TOKEN must be supplied');
const client = await Effect.runPromise(
	makeGitHub({
		retry: { enabled: false },
		throttle: { enabled: false },
		baseUrl: ghes.href.replace(/\/$/, ''),
		auth: token,
		request: {
			fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
				const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
				if (url.origin !== ghes.origin)
					throw new Error('Refusing a request outside the supplied GHES origin');
				const response = await fetch(input, { ...init, redirect: 'manual' });
				if (response.status >= 300 && response.status < 400) throw new Error('GHES returned a redirect');
				return response;
			},
		},
	}),
);
const user = await Effect.runPromise(client.request('GET /user')).catch(() => {
	throw new Error('GHES request failed');
});
if (user.status !== 200 || typeof user.data.login !== 'string') {
	throw new Error('GHES user response failed validation');
}
console.log('GHES authenticated GET /user: 200');
lambda.searchParams.set('state', 'effect-octokit-smoke');
const response = await fetch(lambda, { redirect: 'manual' });
const location = response.headers.get('location');
if (
	response.status !== 302 ||
	!location ||
	new URL(location, lambda).searchParams.get('state') !== 'effect-octokit-smoke'
) {
	throw new Error('Lambda login response failed validation');
}
console.log('Lambda OAuth login: 302 with expected state');
