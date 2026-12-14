import { Effect } from 'effect';
import { HttpBody } from 'effect/http';
import type { Endpoints as EnterpriseCloudEndpoints } from './generated/enterprise-cloud.ts';
import type { Endpoints as EnterpriseServerEndpoints } from './generated/enterprise-server.ts';
import { removeTrailingSlashes } from './http/request.ts';
import type { GitHubOptions, RequestHeaders } from './index.ts';
import { GitHub, GitHubError } from './index.ts';

export type { EnterpriseCloudEndpoints, EnterpriseServerEndpoints };

export const enterpriseServerLayer = (server: string, options?: Omit<GitHubOptions, 'baseUrl'>) => {
	const root = removeTrailingSlashes(server);
	return GitHub.layer({ ...options, baseUrl: root.endsWith('/api/v3') ? root : `${root}/api/v3` });
};

type Arguments<P> =
	Record<never, never> extends P
		? [parameters?: P & { readonly headers?: RequestHeaders }]
		: [parameters: P & { readonly headers?: RequestHeaders }];

function prepareParameters(route: string, parameters: Record<string, unknown>) {
	if (route === 'PUT /enterprises/{enterprise}/copilot/content_exclusion') {
		const { body, ...rest } = parameters;
		return { ...rest, data: body };
	}
	if (route === 'DELETE /enterprises/{enterprise}/credential-authorizations') {
		const { integration_id, ...rest } = parameters;
		return { ...rest, query: { integration_id } };
	}
	if (route === 'POST /manage/v1/config/init' || route === 'PUT /manage/v1/config/license') {
		const { apply, headers, ...fields } = parameters;
		const form = new FormData();
		for (const [name, value] of Object.entries(fields)) form.set(name, String(value));
		return { headers, query: { apply }, data: HttpBody.formData(form) };
	}
	return parameters;
}

/** Additional routes specific to GitHub Enterprise Server. Supply the API version supported by your server. */
export function enterpriseRequest<Route extends keyof EnterpriseServerEndpoints>(
	route: Route,
	...args: Arguments<EnterpriseServerEndpoints[Route]['parameters']>
) {
	return Effect.flatMap(GitHub, (github) => {
		if (!github.baseUrl.endsWith('/api/v3'))
			return Effect.fail(
				new GitHubError({ message: 'Expected a GitHub Enterprise Server API base URL ending in /api/v3' }),
			);
		return github.raw<EnterpriseServerEndpoints[Route]['response']['data']>(
			route,
			prepareParameters(route, { ...args[0] }),
		);
	});
}

export function enterpriseCloudRequest<Route extends keyof EnterpriseCloudEndpoints>(
	route: Route,
	...args: Arguments<EnterpriseCloudEndpoints[Route]['parameters']>
) {
	return Effect.flatMap(GitHub, (github) =>
		github.raw<EnterpriseCloudEndpoints[Route]['response']['data']>(
			route,
			prepareParameters(route, { ...args[0] }),
		),
	);
}
