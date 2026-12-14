// @generated from github/rest-api-description@0c949b6ae5e662b4f8bbb697f0a73bb543e400fc/descriptions/api.github.com/api.github.com.2026-03-10.json by tools/generate-rest.ts.
import type { OperationDefinitions } from '../../rest/operation.ts';
import definitions from './operations-git.json' with { type: 'json' };
import type { Definition } from '../definition.ts';
import group0 from './components-git.json' with { type: 'json' };
import group1 from './components-git-other-pulls-repos.json' with { type: 'json' };
export const components = { ...group0, ...group1 } as unknown as Record<string, Definition>;
export const routes = {
	"git/create-blob": "POST /repos/{owner}/{repo}/git/blobs",
	"git/get-blob": "GET /repos/{owner}/{repo}/git/blobs/{file_sha}",
	"git/create-commit": "POST /repos/{owner}/{repo}/git/commits",
	"git/get-commit": "GET /repos/{owner}/{repo}/git/commits/{commit_sha}",
	"git/list-matching-refs": "GET /repos/{owner}/{repo}/git/matching-refs/{ref}",
	"git/get-ref": "GET /repos/{owner}/{repo}/git/ref/{ref}",
	"git/create-ref": "POST /repos/{owner}/{repo}/git/refs",
	"git/update-ref": "PATCH /repos/{owner}/{repo}/git/refs/{ref}",
	"git/delete-ref": "DELETE /repos/{owner}/{repo}/git/refs/{ref}",
	"git/create-tag": "POST /repos/{owner}/{repo}/git/tags",
	"git/get-tag": "GET /repos/{owner}/{repo}/git/tags/{tag_sha}",
	"git/create-tree": "POST /repos/{owner}/{repo}/git/trees",
	"git/get-tree": "GET /repos/{owner}/{repo}/git/trees/{tree_sha}"
} as const;
export const operations = definitions as unknown as OperationDefinitions;
