import { Effect, Schema } from 'effect';
import { GitHubError } from '../http/model.ts';

export const InstallationScope = Schema.Struct({
	repositories: Schema.optional(Schema.Array(Schema.String)),
	repository_ids: Schema.optional(Schema.Array(Schema.Int)),
	permissions: Schema.optional(Schema.Record(Schema.String, Schema.String)),
});
export type InstallationScope = typeof InstallationScope.Type;

const RepositoryId = Schema.Int.check(Schema.isGreaterThan(0));
const RepositoryFullName = Schema.String.check(Schema.isPattern(/^[^/]+\/[^/]+$/u));

export const InstallationTokenGrantPolicy = Schema.Struct({
	expectedRepositories: Schema.optional(
		Schema.Array(
			Schema.Struct({
				id: RepositoryId,
				fullName: RepositoryFullName,
			}),
		),
	),
});
export type InstallationTokenGrantPolicy = typeof InstallationTokenGrantPolicy.Type;

const grantErrorMessages = {
	InvalidScope: 'Strict installation tokens require a repository scope and explicit permissions',
	InvalidRepositoryGrant: 'GitHub returned missing or invalid installation token repository details',
	RepositoryMismatch: 'GitHub installation token repository grant does not match the requested repositories',
	InvalidPermissionGrant: 'GitHub returned missing or invalid installation token permission details',
	PermissionMismatch: 'GitHub installation token permission grant does not match the requested permissions',
} as const;

export class InstallationTokenGrantError extends GitHubError {
	constructor(readonly reason: keyof typeof grantErrorMessages) {
		super({ message: grantErrorMessages[reason] });
	}
}

const decodeRepositories = Schema.decodeUnknownEffect(
	Schema.Struct({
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

function matchesSet<A>(expected: readonly A[], granted: readonly (A | undefined)[]) {
	const remaining = new Set<A | undefined>(expected);
	return (
		remaining.size === expected.length &&
		granted.length === expected.length &&
		granted.every((value) => remaining.delete(value))
	);
}

function hasDuplicates<A>(values: readonly (A | undefined)[]) {
	const present = values.filter((value) => value !== undefined);
	return new Set(present).size !== present.length;
}

export const validateInstallationTokenGrant = Effect.fnUntraced(function* (
	data: unknown,
	scope: InstallationScope,
	policy: InstallationTokenGrantPolicy,
) {
	const { repositories } = yield* decodeRepositories(data).pipe(
		Effect.mapError(() => new InstallationTokenGrantError('InvalidRepositoryGrant')),
	);
	const ids = repositories.map(({ id }) => id);
	const fullNames = repositories.map(({ full_name }) => full_name?.toLowerCase());
	const names = fullNames.map((name) => name?.slice(name.indexOf('/') + 1));
	const expected = policy.expectedRepositories;
	if (
		hasDuplicates(ids) ||
		hasDuplicates(fullNames) ||
		(scope.repository_ids !== undefined && !matchesSet(scope.repository_ids, ids)) ||
		(scope.repositories !== undefined &&
			!matchesSet(
				scope.repositories.map((name) => name.toLowerCase()),
				names,
			)) ||
		(expected !== undefined &&
			!matchesSet(
				expected.map(({ id, fullName }) => `${id}:${fullName}`),
				repositories.map((repo, i) => `${repo.id}:${fullNames[i]}`),
			))
	)
		return yield* new InstallationTokenGrantError('RepositoryMismatch');

	const { permissions } = yield* decodePermissions(data).pipe(
		Effect.mapError(() => new InstallationTokenGrantError('InvalidPermissionGrant')),
	);
	const requested = scope.permissions ?? {};
	if (
		Object.entries(requested).some(
			([name, level]) => !Object.hasOwn(permissions, name) || permissions[name] !== level,
		) ||
		Object.entries(permissions).some(
			([name, level]) => !Object.hasOwn(requested, name) && (name !== 'metadata' || level !== 'read'),
		)
	)
		return yield* new InstallationTokenGrantError('PermissionMismatch');
});
