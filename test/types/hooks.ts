import { Effect } from 'effect';
import type { Hooks } from '../../src/octokit/hooks.ts';

declare const hooks: Hooks;
hooks.before('request', (options) =>
	Effect.sync(() => {
		options.headers.accept = 'application/json';
	}),
);
hooks.after('request', (response) => Effect.sync(() => response.status));
hooks.error('request', (error) => Effect.succeed(error.message));
hooks.wrap('request', (request, options) => Effect.promise(() => Promise.resolve(request(options))));
