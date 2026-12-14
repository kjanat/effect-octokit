import { Effect, Layer } from 'effect';
import type { GitHubOptions, Secret } from './index.ts';
import { GitHub, GitHubError, makeGitHub } from './index.ts';

export function layerWithTokenProvider<E, R>(
	provider: Effect.Effect<Secret | undefined, E, R>,
	options: Omit<GitHubOptions, 'auth' | 'token'> = {},
) {
	return Layer.effect(
		GitHub,
		Effect.gen(function* () {
			const context = yield* Effect.context<R>();
			const token = provider.pipe(
				Effect.provideContext(context),
				Effect.mapError((cause) => new GitHubError({ message: 'GitHub credential lookup failed', cause })),
			);
			return yield* makeGitHub({ ...options, token });
		}),
	);
}
