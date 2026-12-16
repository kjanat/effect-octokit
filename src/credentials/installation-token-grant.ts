import { Effect, Schema } from 'effect';
import { installationGrantReasons } from '../http/diagnostic.ts';
import { GitHubError } from '../http/model.ts';
import type { StrictInstallationTokenRequest } from './installation-token-request.ts';

export const RepositoryId = Schema.Int.check(Schema.isGreaterThan(0));
export const RepositoryName = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_.-]+$/u));
export const RepositoryFullName = Schema.String.check(
	Schema.isPattern(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u),
);

const grantErrorMessages = {
	AuthorizationOverride: 'Strict installation authentication cannot be overridden',
	InvalidScope: 'Invalid strict installation token request',
	UnknownPermission: 'Unknown strict installation token permission',
	InvalidPermissionLevel: 'Invalid access level for a strict installation token permission',
	InvalidRepositoryGrant: 'GitHub returned missing or invalid installation token repository details',
	RepositoryMismatch: 'GitHub installation token repository grant does not match the requested repositories',
	InvalidPermissionGrant: 'GitHub returned missing or invalid installation token permission details',
	PermissionMismatch: 'GitHub installation token permission grant does not match the requested permissions',
} as const;

export type InstallationTokenGrantErrorReason = keyof typeof grantErrorMessages;

export class InstallationTokenGrantError extends GitHubError {
	constructor(
		readonly reason: InstallationTokenGrantErrorReason,
		requestId?: string,
	) {
		super({
			message: grantErrorMessages[reason],
			headers: requestId === undefined ? undefined : { 'x-github-request-id': requestId },
		});
		if (Object.hasOwn(grantErrorMessages, reason)) installationGrantReasons.set(this, reason);
	}
}

const decodeRepositories = Schema.decodeUnknownEffect(
	Schema.Struct({
		repository_selection: Schema.optionalKey(Schema.Literals(['all', 'selected'])),
		repositories: Schema.Array(
			Schema.Struct({
				id: Schema.optional(RepositoryId),
				full_name: Schema.optional(RepositoryFullName),
			}),
		),
	}),
);

const decodePermissions = Schema.decodeUnknownEffect(
	Schema.Struct({ permissions: Schema.Record(Schema.String, Schema.String) }),
);

export function hasDuplicates<A>(values: readonly (A | undefined)[]) {
	const present = values.filter((value) => value !== undefined);
	return new Set(present).size !== present.length;
}

function repositoryFailure<A>(expected: readonly A[], granted: readonly (A | undefined)[]) {
	if (granted.some((value) => value === undefined)) return 'InvalidRepositoryGrant';
	const remaining = new Set<A | undefined>(expected);
	if (granted.length !== expected.length || !granted.every((value) => remaining.delete(value)))
		return 'RepositoryMismatch';
}

function compareRepositories(
	expected: StrictInstallationTokenRequest['repositories'],
	granted: ReadonlyArray<{ readonly id?: number; readonly full_name?: string }>,
) {
	const ids = granted.map(({ id }) => id);
	const fullNames = granted.map(({ full_name }) => full_name?.toLowerCase());
	if (hasDuplicates(ids) || hasDuplicates(fullNames)) return 'RepositoryMismatch';
	switch (expected.by) {
		case 'id':
			return repositoryFailure(expected.ids, ids);
		case 'name':
			return repositoryFailure(
				expected.names,
				fullNames.map((name) => name?.slice(name.indexOf('/') + 1)),
			);
		case 'identity':
			return repositoryFailure(
				expected.identities.map(({ id, fullName }) => `${id}:${fullName}`),
				ids.map((id, i) =>
					id === undefined || fullNames[i] === undefined ? undefined : `${id}:${fullNames[i]}`,
				),
			);
	}
}

export const validateInstallationTokenGrant = Effect.fnUntraced(function* (
	data: unknown,
	request: StrictInstallationTokenRequest,
	requestId: string | undefined,
) {
	const failureFor = (reason: InstallationTokenGrantErrorReason) =>
		new InstallationTokenGrantError(reason, requestId);
	const { repositories, repository_selection } = yield* decodeRepositories(data).pipe(
		Effect.mapError(() => failureFor('InvalidRepositoryGrant')),
	);
	if (repository_selection === 'all') return yield* failureFor('RepositoryMismatch');
	const failure = compareRepositories(request.repositories, repositories);
	if (failure) return yield* failureFor(failure);

	const { permissions } = yield* decodePermissions(data).pipe(
		Effect.mapError(() => failureFor('InvalidPermissionGrant')),
	);
	const requested = request.permissions;
	if (
		Object.entries(requested).some(
			([name, level]) => !Object.hasOwn(permissions, name) || permissions[name] !== level,
		) ||
		Object.entries(permissions).some(
			([name, level]) => !Object.hasOwn(requested, name) && (name !== 'metadata' || level !== 'read'),
		)
	)
		return yield* failureFor('PermissionMismatch');
});
