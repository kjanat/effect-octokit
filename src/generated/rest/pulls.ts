// @generated from github/rest-api-description@0c949b6ae5e662b4f8bbb697f0a73bb543e400fc/descriptions/api.github.com/api.github.com.2026-03-10.json by tools/generate-rest.ts.
import type { OperationDefinitions } from '../../rest/operation.ts';
import definitions from './operations-pulls.json' with { type: 'json' };
import type { Definition } from '../definition.ts';
import group0 from './components-actions-checks-other-pulls-repos.json' with { type: 'json' };
import group1 from './components-actions-checks-other-pulls-repos-webhooks.json' with { type: 'json' };
import group2 from './components-actions-other-pulls-repos-webhooks.json' with { type: 'json' };
import group3 from './components-git-other-pulls-repos.json' with { type: 'json' };
import group4 from './components-other-pulls.json' with { type: 'json' };
import group5 from './components-other-pulls-repos.json' with { type: 'json' };
import group6 from './components-other-pulls-repos-webhooks.json' with { type: 'json' };
import group7 from './components-other-pulls-webhooks.json' with { type: 'json' };
import group8 from './components-pulls.json' with { type: 'json' };
import group9 from './components-pulls-repos.json' with { type: 'json' };
import group10 from './components-pulls-webhooks.json' with { type: 'json' };
export const components = { ...group0, ...group1, ...group2, ...group3, ...group4, ...group5, ...group6, ...group7, ...group8, ...group9, ...group10 } as unknown as Record<string, Definition>;
export const routes = {
	"pulls/list": "GET /repos/{owner}/{repo}/pulls",
	"pulls/create": "POST /repos/{owner}/{repo}/pulls",
	"pulls/list-review-comments-for-repo": "GET /repos/{owner}/{repo}/pulls/comments",
	"pulls/get-review-comment": "GET /repos/{owner}/{repo}/pulls/comments/{comment_id}",
	"pulls/update-review-comment": "PATCH /repos/{owner}/{repo}/pulls/comments/{comment_id}",
	"pulls/delete-review-comment": "DELETE /repos/{owner}/{repo}/pulls/comments/{comment_id}",
	"pulls/get": "GET /repos/{owner}/{repo}/pulls/{pull_number}",
	"pulls/update": "PATCH /repos/{owner}/{repo}/pulls/{pull_number}",
	"pulls/list-review-comments": "GET /repos/{owner}/{repo}/pulls/{pull_number}/comments",
	"pulls/create-review-comment": "POST /repos/{owner}/{repo}/pulls/{pull_number}/comments",
	"pulls/create-reply-for-review-comment": "POST /repos/{owner}/{repo}/pulls/{pull_number}/comments/{comment_id}/replies",
	"pulls/list-commits": "GET /repos/{owner}/{repo}/pulls/{pull_number}/commits",
	"pulls/request-copilot-code-review": "POST /repos/{owner}/{repo}/pulls/{pull_number}/copilot-code-review",
	"pulls/list-files": "GET /repos/{owner}/{repo}/pulls/{pull_number}/files",
	"pulls/check-if-merged": "GET /repos/{owner}/{repo}/pulls/{pull_number}/merge",
	"pulls/merge": "PUT /repos/{owner}/{repo}/pulls/{pull_number}/merge",
	"pulls/merge-async": "PUT /repos/{owner}/{repo}/pulls/{pull_number}/merge-async",
	"pulls/get-merge-async-result": "GET /repos/{owner}/{repo}/pulls/{pull_number}/merge-async/{uuid}",
	"pulls/list-requested-reviewers": "GET /repos/{owner}/{repo}/pulls/{pull_number}/requested_reviewers",
	"pulls/request-reviewers": "POST /repos/{owner}/{repo}/pulls/{pull_number}/requested_reviewers",
	"pulls/remove-requested-reviewers": "DELETE /repos/{owner}/{repo}/pulls/{pull_number}/requested_reviewers",
	"pulls/rerequest-reviewers": "POST /repos/{owner}/{repo}/pulls/{pull_number}/requested_reviewers/rerequest",
	"pulls/list-reviews": "GET /repos/{owner}/{repo}/pulls/{pull_number}/reviews",
	"pulls/create-review": "POST /repos/{owner}/{repo}/pulls/{pull_number}/reviews",
	"pulls/get-review": "GET /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}",
	"pulls/update-review": "PUT /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}",
	"pulls/delete-pending-review": "DELETE /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}",
	"pulls/list-comments-for-review": "GET /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}/comments",
	"pulls/dismiss-review": "PUT /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}/dismissals",
	"pulls/submit-review": "POST /repos/{owner}/{repo}/pulls/{pull_number}/reviews/{review_id}/events",
	"pulls/update-branch": "PUT /repos/{owner}/{repo}/pulls/{pull_number}/update-branch"
} as const;
export const operations = definitions as unknown as OperationDefinitions;
