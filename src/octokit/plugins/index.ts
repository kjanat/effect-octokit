export { Octokit as Core } from '@octokit/core';
export { createOrUpdateTextFile as textFilePlugin } from '@octokit/plugin-create-or-update-text-file';
export { enterpriseCloud } from '@octokit/plugin-enterprise-cloud';
export { enterpriseCompatibility } from '@octokit/plugin-enterprise-compatibility';
export * from '@octokit/plugin-enterprise-server';
export { paginateGraphQL, VERSION as graphqlPaginationVersion } from '@octokit/plugin-paginate-graphql';
export { isPaginatingEndpoint, paginateRest, paginatingEndpoints } from '@octokit/plugin-paginate-rest';
export { requestLog } from '@octokit/plugin-request-log';
export { legacyRestEndpointMethods, restEndpointMethods } from '@octokit/plugin-rest-endpoint-methods';
export { retry, VERSION as retryVersion } from '@octokit/plugin-retry';
export { throttling } from '@octokit/plugin-throttling';
export { Octokit as RestOctokit } from '@octokit/rest';
export { Octokit, RequestError } from 'octokit';
export type { ComposePaginateRest } from '../pagination/compose.ts';
export { composePaginateRest } from '../pagination/compose.ts';
export * from './extensions.ts';
export type { Enterprise, EnterpriseMethod, EnterpriseNamespace, EnterpriseProfile } from './profiles.js';
export { bindEnterprise } from './profiles.js';

import { Octokit as EnterpriseClient } from '@octokit/core';
import { enterpriseCloud } from '@octokit/plugin-enterprise-cloud';
import * as serverPlugins from '@octokit/plugin-enterprise-server';
import { Effect } from 'effect';
import type { OctokitError } from '../../effect/errors/index.ts';
import { classifyError } from '../../effect/errors/index.ts';
import type { Enterprise, EnterpriseProfile } from './profiles.js';
import { bindEnterprise } from './profiles.js';

const profiles = { enterpriseCloud, ...serverPlugins };
export function makeEnterprise<P extends EnterpriseProfile>(
	profile: P,
	options?: ConstructorParameters<typeof EnterpriseClient>[0],
): Effect.Effect<Enterprise<P>, OctokitError> {
	return Effect.try({
		try: () => bindEnterprise(new (EnterpriseClient.plugin(profiles[profile]))(options), profile),
		catch: classifyError,
	});
}

export type { TextFileOptions } from './text-file.ts';
export { updateTextFile } from './text-file.ts';
