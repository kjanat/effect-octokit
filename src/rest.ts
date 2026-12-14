import * as actions from './generated/rest/actions.ts';
import * as checks from './generated/rest/checks.ts';
import * as git from './generated/rest/git.ts';
import * as other from './generated/rest/other.ts';
import * as pulls from './generated/rest/pulls.ts';
import * as repos from './generated/rest/repos.ts';
import { routes } from './generated/routes.ts';
import type { Operation, OperationId } from './rest/operation.ts';
import { makeOperation } from './rest/operation.ts';

export type { Components, Endpoints, WebhookPayloads } from './generated/endpoints.ts';
export { webhookSchema } from './rest/webhooks.ts';
export type { Operation, OperationId };
export { routes };

export const operation: <K extends OperationId>(id: K) => Operation<K> = makeOperation(
	routes,
	{
		...actions.operations,
		...checks.operations,
		...git.operations,
		...pulls.operations,
		...repos.operations,
		...other.operations,
	},
	{
		...actions.components,
		...checks.components,
		...git.components,
		...pulls.components,
		...repos.components,
		...other.components,
	},
);
