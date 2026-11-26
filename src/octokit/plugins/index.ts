import { Effect, Stream } from 'effect';
import { operation } from '../../effect/execution/index.ts';

export { bindEnterprise, type EnterpriseMethod, type EnterpriseNamespace } from './profiles.js';

/** Constructors available to an extension without imposing a plugin contract. */
export const extensionTools = { Effect, Stream, operation };

/** Build a typed extension from the actual client supplied by the caller. */
export const extend = <Client, Extension>(
	client: Client,
	adapter: (client: Client, tools: typeof extensionTools) => Extension,
): Extension => adapter(client, extensionTools);

/** Adapt the optional create-or-update-text-file plugin's instance method. */
export const createOrUpdateTextFile =
	<Options, Result>(client: { createOrUpdateTextFile(options: Options): PromiseLike<Result> }) =>
	(options: Options) =>
		operation(() => client.createOrUpdateTextFile(options));

/** Adapt the optional plugin's standalone composition function. */
export const composeCreateOrUpdateTextFile =
	<Client, Options, Result>(
		compose: (client: Client, options: Options) => PromiseLike<Result>,
		client: Client,
	) =>
	(options: Options) =>
		operation(() => compose(client, options));
