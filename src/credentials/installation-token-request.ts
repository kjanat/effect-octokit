import { Array as Arr, Effect, Equal, Hash, Option, Order, Predicate, Schema } from 'effect';
import { appPermissionLevels } from '../generated/app-permissions.ts';
import type { Components } from '../generated/endpoints.ts';
import { GitHubError } from '../http/model.ts';
import {
	hasDuplicates,
	InstallationTokenGrantError,
	RepositoryFullName,
	RepositoryId,
	RepositoryName,
} from './installation-token-grant.ts';

const InstallationScope = Schema.Struct({
	repositories: Schema.optional(Schema.Array(Schema.String)),
	repository_ids: Schema.optional(Schema.Array(Schema.Int)),
	permissions: Schema.optional(Schema.Record(Schema.String, Schema.String)),
});
export type InstallationScope = typeof InstallationScope.Type;

const InstallationId = Schema.Int.check(Schema.isGreaterThan(0));
const RepositoryIdentity = Schema.Struct({ id: RepositoryId, fullName: RepositoryFullName });
const repositoryLimit = Schema.isMaxLength(500);
const StrictRequest = Schema.Struct({
	verification: Schema.Literal('strict'),
	repositories: Schema.Union([
		Schema.Struct({
			by: Schema.Literal('id'),
			ids: Schema.NonEmptyArray(RepositoryId).check(repositoryLimit),
		}),
		Schema.Struct({
			by: Schema.Literal('name'),
			names: Schema.NonEmptyArray(RepositoryName).check(repositoryLimit),
		}),
		Schema.Struct({
			by: Schema.Literal('identity'),
			identities: Schema.NonEmptyArray(RepositoryIdentity).check(repositoryLimit),
		}),
	]),
	permissions: Schema.Unknown,
});
export type StrictInstallationTokenRequest = Omit<typeof StrictRequest.Type, 'permissions'> & {
	readonly permissions: Readonly<Components['app-permissions']>;
};
export type InstallationTokenRequest =
	(InstallationScope & { readonly verification?: never }) | StrictInstallationTokenRequest;
export type InstallationTokenArguments = [id: number, request?: InstallationTokenRequest];

const decodeStrict = Schema.decodeUnknownOption(
	Schema.Struct({ id: InstallationId, strict: StrictRequest }),
	{ onExcessProperty: 'error' },
);
const decodePermissive = Schema.decodeUnknownOption(
	Schema.Struct({ id: InstallationId, scope: InstallationScope }),
);

type RequestData =
	| { readonly id: number; readonly scope: InstallationScope; readonly strict?: never }
	| { readonly id: number; readonly strict: StrictInstallationTokenRequest; readonly scope?: never };

// Bump when a strict grant accepted by an earlier validator must no longer be reused.
const validationRevision = 1;

export class PreparedInstallationRequest implements Equal.Equal {
	readonly key: string;

	constructor(readonly data: RequestData) {
		this.key = JSON.stringify(data.strict ? { ...data, validationRevision } : data);
	}

	[Hash.symbol]() {
		return Hash.string(this.key);
	}

	[Equal.symbol](other: Equal.Equal): boolean {
		return other instanceof PreparedInstallationRequest && this.key === other.key;
	}

	toScope(): InstallationScope {
		const { strict, scope } = this.data;
		if (!strict) return scope;
		const { repositories, permissions } = strict;
		switch (repositories.by) {
			case 'id':
				return { repository_ids: repositories.ids, permissions };
			case 'name':
				return { repositories: repositories.names, permissions };
			case 'identity':
				return { repository_ids: repositories.identities.map(({ id }) => id), permissions };
		}
	}
}

function normalizeRepositories(repositories: StrictInstallationTokenRequest['repositories']) {
	switch (repositories.by) {
		case 'id': {
			const { ids } = repositories;
			if (!hasDuplicates(ids)) return { by: repositories.by, ids: Arr.sort(ids, Order.Number) };
			break;
		}
		case 'name': {
			const names = Arr.map(repositories.names, (name) => name.toLowerCase());
			if (!hasDuplicates(names)) return { by: repositories.by, names: Arr.sort(names, Order.String) };
			break;
		}
		case 'identity': {
			const identities = Arr.map(repositories.identities, ({ id, fullName }) => ({
				id,
				fullName: fullName.toLowerCase(),
			}));
			if (
				!hasDuplicates(identities.map(({ id }) => id)) &&
				!hasDuplicates(identities.map(({ fullName }) => fullName))
			)
				return {
					by: repositories.by,
					identities: Arr.sort(
						identities,
						Order.mapInput(Order.Number, (repository: typeof RepositoryIdentity.Type) => repository.id),
					),
				};
			break;
		}
	}
}

const levels: Readonly<Record<string, readonly string[]>> = appPermissionLevels;

function normalizePermissions(input: unknown) {
	if (!Predicate.isObject(input)) return 'InvalidScope';
	// A Map or class instance must not silently become an empty permission set.
	const prototype: unknown = Object.getPrototypeOf(input);
	if (prototype !== null && (typeof prototype !== 'object' || Object.getPrototypeOf(prototype) !== null))
		return 'InvalidScope';
	const entries = Object.entries(input).sort(([a], [b]) => Order.String(a, b));
	if (entries.length !== Reflect.ownKeys(input).length) return 'InvalidScope';
	for (const [name, level] of entries) {
		if (!Object.hasOwn(levels, name)) return 'UnknownPermission';
		if (typeof level !== 'string' || !levels[name].includes(level)) return 'InvalidPermissionLevel';
	}
	return Object.fromEntries(entries) as StrictInstallationTokenRequest['permissions'];
}

const invalidScope = () => Effect.fail(new InstallationTokenGrantError('InvalidScope'));

export function prepareInstallationRequest(...input: InstallationTokenArguments) {
	const [id, request = {}] = input;
	// Reject the former preview's third argument before entering the permissive path.
	if (input.length > 2) return invalidScope();
	if (Predicate.isObject(request) && 'verification' in request) {
		const result = decodeStrict({ id, strict: request });
		if (Option.isNone(result)) return invalidScope();
		const repositories = normalizeRepositories(result.value.strict.repositories);
		if (!repositories) return invalidScope();
		const permissions = normalizePermissions(result.value.strict.permissions);
		if (typeof permissions === 'string') return Effect.fail(new InstallationTokenGrantError(permissions));
		return Effect.succeed(
			new PreparedInstallationRequest({
				id,
				strict: { verification: 'strict', repositories, permissions },
			}),
		);
	}
	const result = decodePermissive({ id, scope: request });
	if (Option.isNone(result))
		return Effect.fail(new GitHubError({ message: 'Invalid GitHub installation or scope' }));
	const { scope } = result.value;
	// Preserve the storage identity produced by released versions for permissive scopes.
	return Effect.succeed(
		new PreparedInstallationRequest({
			id,
			scope: {
				repositories: scope.repositories?.toSorted(),
				repository_ids: scope.repository_ids?.toSorted(),
				permissions:
					scope.permissions &&
					Object.fromEntries(Object.entries(scope.permissions).sort(([a], [b]) => a.localeCompare(b))),
			},
		}),
	);
}
