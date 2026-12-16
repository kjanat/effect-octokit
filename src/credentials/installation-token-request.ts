import { Array as Arr, Effect, Equal, Hash, Option, Order, Predicate, Schema } from 'effect';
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
const StrictInstallationTokenRequest = Schema.Struct({
	verification: Schema.Literal('strict'),
	repositories: Schema.Union([
		Schema.Struct({ by: Schema.Literal('id'), ids: Schema.NonEmptyArray(RepositoryId) }),
		Schema.Struct({ by: Schema.Literal('name'), names: Schema.NonEmptyArray(RepositoryName) }),
		Schema.Struct({ by: Schema.Literal('identity'), identities: Schema.NonEmptyArray(RepositoryIdentity) }),
	]),
	permissions: Schema.Record(
		Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_]*$/u)),
		Schema.Literals(['read', 'write', 'admin']),
	),
});
export type StrictInstallationTokenRequest = typeof StrictInstallationTokenRequest.Type;
export type InstallationTokenRequest =
	(InstallationScope & { readonly verification?: never }) | StrictInstallationTokenRequest;
export type InstallationTokenArguments = [id: number, request?: InstallationTokenRequest];

const decodeStrict = Schema.decodeUnknownOption(
	Schema.Struct({ id: InstallationId, strict: StrictInstallationTokenRequest }),
	{ onExcessProperty: 'error' },
);
const decodePermissive = Schema.decodeUnknownOption(
	Schema.Struct({ id: InstallationId, scope: InstallationScope }),
);

type RequestData =
	| { readonly id: number; readonly scope: InstallationScope; readonly strict?: never }
	| { readonly id: number; readonly strict: StrictInstallationTokenRequest; readonly scope?: never };

class PreparedInstallationRequest implements Equal.Equal {
	readonly key: string;

	constructor(readonly data: RequestData) {
		this.key = JSON.stringify(data);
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
		const permissions = Object.fromEntries(
			Object.entries(result.value.strict.permissions).sort(([a], [b]) => Order.String(a, b)),
		);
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
