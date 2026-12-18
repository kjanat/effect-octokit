import { Clock, Effect } from 'effect';
import { HttpClientRequest, HttpClientResponse } from 'effect/http';
import type { Authorize } from '../http/client.ts';
import type { GitHubOptions, Secret } from '../http/model.ts';
import { GitHubError } from '../http/model.ts';
import { InstallationTokenGrantError } from './installation-token-grant.ts';

type Credential = { readonly token: Secret; readonly expiresAt?: number };
type Use = 'app' | 'strict-mint' | 'installation' | 'strict-installation';

// Preparation can repeat, but only the HTTP client owns transport.
export function appAuthorization(
	use: Use,
	credential: Effect.Effect<Credential, GitHubError>,
	hook: GitHubOptions['beforeRequest'],
): Authorize {
	const strict = use === 'strict-mint' || use === 'strict-installation';
	const jwt = use === 'app' || use === 'strict-mint';
	return Effect.fnUntraced(function* (request, prepareDispatch, admit) {
		if (strict && request.headers.authorization !== undefined)
			return yield* new InstallationTokenGrantError('AuthorizationOverride');
		for (let attempt = 0; attempt < 2; attempt++) {
			const { token, expiresAt } = yield* credential;
			const signed = request.headers.authorization ? request : HttpClientRequest.bearerToken(request, token);
			const bearer = signed.headers.authorization;
			const outgoing = !hook
				? signed
				: strict
					? yield* strictHook(signed, hook, use === 'strict-mint')
					: yield* hook(signed);
			const ready = yield* prepareDispatch(outgoing);
			const sdkBearer = !request.headers.authorization && ready.request.headers.authorization === bearer;
			const earliest = yield* admit(sdkBearer ? expiresAt : undefined);
			if (earliest === undefined) return ready;
			if (attempt === 0 && expiresAt !== undefined) {
				// SDK JWTs last nine minutes. GitHub grants have no minimum
				// lifetime, so request those at the projected turn itself.
				const refresh = jwt ? Math.max(expiresAt, earliest - 60_000) : earliest;
				const delay = refresh - (yield* Clock.currentTimeMillis);
				if (delay > 0) yield* Effect.sleep(delay);
			}
		}
		const kind = jwt ? 'App JWT' : 'installation token';
		return yield* new GitHubError({ message: `GitHub ${kind} expired before dispatch` });
	});
}

const strictHook = Effect.fnUntraced(function* (
	signed: HttpClientRequest.HttpClientRequest,
	hook: NonNullable<GitHubOptions['beforeRequest']>,
	mint: boolean,
) {
	const authorization = signed.headers.authorization;
	// A mint hook can decorate headers without receiving the mutable scope bytes.
	const view = mint ? HttpClientRequest.make('POST')(signed.url, { headers: { ...signed.headers } }) : signed;
	const outgoing = yield* hook(view);
	if (outgoing.headers.authorization !== authorization)
		return yield* new InstallationTokenGrantError('AuthorizationOverride');
	if (!mint) return outgoing;
	if (
		outgoing.method !== signed.method ||
		outgoing.url !== signed.url ||
		outgoing.urlParams.params.length ||
		outgoing.hash._tag !== 'None' ||
		outgoing.body._tag !== 'Empty'
	)
		return yield* new GitHubError({ message: 'Strict installation mint hooks may only set headers' });
	return HttpClientRequest.setBody(
		HttpClientRequest.make('POST')(signed.url, { headers: { ...signed.headers, ...outgoing.headers } }),
		signed.body,
	);
});

// Build a separate response so even native response access cannot expose the grant or JWT.
export function strictMintObserver(observe: GitHubOptions['afterResponse']): GitHubOptions['afterResponse'] {
	if (!observe) return;
	return ({ request, status, headers }) =>
		Effect.try({
			try: () => {
				if (!Number.isInteger(status) || status < 200 || status > 599)
					throw new RangeError('Invalid HTTP status');
				const requestId = headers['x-github-request-id'];
				const metadata = new Response(null, {
					status,
					headers: requestId === undefined ? undefined : { 'x-github-request-id': requestId },
				});
				return HttpClientResponse.fromWeb(HttpClientRequest.make('POST')(request.url), metadata);
			},
			catch: () => new GitHubError({ message: 'Invalid GitHub mint response metadata' }),
		}).pipe(Effect.flatMap(observe));
}
