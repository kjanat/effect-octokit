// @generated from github/rest-api-description@0c949b6ae5e662b4f8bbb697f0a73bb543e400fc/descriptions/api.github.com/api.github.com.2026-03-10.json by tools/generate-rest.ts.
import type { OperationDefinitions } from '../../rest/operation.ts';
import definitions from './operations-checks.json' with { type: 'json' };
import type { Definition } from '../definition.ts';
import group0 from './components-actions-checks-other-pulls-repos.json' with { type: 'json' };
import group1 from './components-actions-checks-other-pulls-repos-webhooks.json' with { type: 'json' };
import group2 from './components-actions-checks-other-repos-webhooks.json' with { type: 'json' };
import group3 from './components-actions-checks-other-webhooks.json' with { type: 'json' };
import group4 from './components-checks.json' with { type: 'json' };
import group5 from './components-checks-webhooks.json' with { type: 'json' };
export const components = { ...group0, ...group1, ...group2, ...group3, ...group4, ...group5 } as unknown as Record<string, Definition>;
export const routes = {
	"checks/create": "POST /repos/{owner}/{repo}/check-runs",
	"checks/get": "GET /repos/{owner}/{repo}/check-runs/{check_run_id}",
	"checks/update": "PATCH /repos/{owner}/{repo}/check-runs/{check_run_id}",
	"checks/list-annotations": "GET /repos/{owner}/{repo}/check-runs/{check_run_id}/annotations",
	"checks/rerequest-run": "POST /repos/{owner}/{repo}/check-runs/{check_run_id}/rerequest",
	"checks/create-suite": "POST /repos/{owner}/{repo}/check-suites",
	"checks/set-suites-preferences": "PATCH /repos/{owner}/{repo}/check-suites/preferences",
	"checks/get-suite": "GET /repos/{owner}/{repo}/check-suites/{check_suite_id}",
	"checks/list-for-suite": "GET /repos/{owner}/{repo}/check-suites/{check_suite_id}/check-runs",
	"checks/rerequest-suite": "POST /repos/{owner}/{repo}/check-suites/{check_suite_id}/rerequest",
	"checks/list-for-ref": "GET /repos/{owner}/{repo}/commits/{ref}/check-runs",
	"checks/list-suites-for-ref": "GET /repos/{owner}/{repo}/commits/{ref}/check-suites"
} as const;
export const operations = definitions as unknown as OperationDefinitions;
