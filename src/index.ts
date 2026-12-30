import { Config, Context, Effect, Layer } from 'effect';
import { HttpClient } from 'effect/http';
import { makeGitHub } from './http/client.ts';
import type { GitHubClient, GitHubOptions, Secret } from './http/model.ts';

export type { Endpoints } from './generated/endpoints.ts';
export * from './git.ts';
export * from './http/model.ts';
export { makeGitHub };

export class GitHub extends Context.Service<GitHub, GitHubClient>()('@kjanat/effect-octokit/GitHub') {
	static layer(options?: GitHubOptions) {
		return Layer.effect(GitHub, makeGitHub(options));
	}
	static layerWithHttpClient(options?: Omit<GitHubOptions, 'httpClient' | 'fetch'>) {
		return Layer.effect(
			GitHub,
			Effect.flatMap(HttpClient.HttpClient, (httpClient) => makeGitHub({ ...options, httpClient })),
		);
	}
	static layerToken(auth: Secret, options?: Omit<GitHubOptions, 'auth' | 'token'>) {
		return GitHub.layer({ ...options, auth });
	}
	static layerConfig(
		token = Config.Redacted('GITHUB_TOKEN'),
		options?: Omit<GitHubOptions, 'auth' | 'token'>,
	) {
		return Layer.effect(
			GitHub,
			Effect.flatMap(token, (auth) => makeGitHub({ ...options, auth })),
		);
	}
}
export { safeDiagnostic } from './http/diagnostic.ts';
