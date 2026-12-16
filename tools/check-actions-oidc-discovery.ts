import { Console, Effect, Schema } from 'effect';
import snapshot from '../test/credentials/fixtures/github-actions-oidc.v1.json' with { type: 'json' };
import { runMain, ToolValidationError } from './runtime.ts';

const decode = Schema.decodeUnknownEffect(
	Schema.Struct({
		issuer: Schema.String,
		jwks_uri: Schema.String,
		claims_supported: Schema.Array(Schema.String),
		id_token_signing_alg_values_supported: Schema.Array(Schema.String),
	}),
);
const discoveryUrl = `${snapshot.issuer}/.well-known/openid-configuration`;

runMain(
	Effect.gen(function* () {
		const document = yield* Effect.tryPromise({
			try: async (signal) => {
				const response = await fetch(discoveryUrl, { signal, redirect: 'error' });
				if (!response.ok) throw Error(`HTTP ${response.status}`);
				const body: unknown = await response.json();
				return body;
			},
			catch: (cause) =>
				new ToolValidationError({ message: `Could not read Actions OIDC discovery: ${String(cause)}` }),
		}).pipe(Effect.timeout('15 seconds'), Effect.flatMap(decode));
		const added = document.claims_supported.filter((name) => !snapshot.claims_supported.includes(name));
		const removed = snapshot.claims_supported.filter((name) => !document.claims_supported.includes(name));
		if (added.length || removed.length) {
			return yield* new ToolValidationError({
				message: `GitHub Actions OIDC claims changed. Added: ${added.join(', ') || '(none)'}. Removed: ${removed.join(', ') || '(none)'}.`,
			});
		}
		if (
			document.issuer !== snapshot.issuer ||
			document.jwks_uri !== snapshot.jwks_uri ||
			JSON.stringify(document.id_token_signing_alg_values_supported.toSorted()) !==
				JSON.stringify(snapshot.id_token_signing_alg_values_supported.toSorted())
		)
			return yield* new ToolValidationError({
				message: 'GitHub Actions OIDC issuer, JWKS URL or algorithms changed.',
			});
		yield* Console.log(
			`GitHub Actions discovery matches the snapshot (${document.claims_supported.length} claims).`,
		);
	}),
);
