import type { Endpoints } from '@octokit/types';
import type { Effect } from 'effect';
import type { OctokitError } from '../../src/effect/errors/index.ts';
import type { Enterprise } from '../../src/octokit/plugins/profiles.ts';
import { expectEffect } from './assertions.ts';

declare const server: Enterprise<'enterpriseServer316'>;
const repository: Effect.Effect<Endpoints['GET /repos/{owner}/{repo}']['response'], OctokitError> =
	server.repos.get({
		owner: 'a',
		repo: 'b',
	});

export { repository };

// @ts-expect-error owner is required by the matching upstream route
expectEffect(server.repos.get({ repo: 'b' }));
// @ts-expect-error this operation does not exist in this profile
server.repos.notAnOperation({});

declare const cloud: Enterprise<'enterpriseCloud'>;
// The enterprise cloud plugin uses colon parameters; these map to the matching modern route.
const runner: Effect.Effect<
	Endpoints['PUT /orgs/{org}/actions/runner-groups/{runner_group_id}/runners/{runner_id}']['response'],
	OctokitError
> = cloud.actions.addSelfHostedRunnerToGroupForOrg({ org: 'a', runner_group_id: 1, runner_id: 2 });

export { runner };
