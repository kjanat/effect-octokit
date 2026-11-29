import { Effect, Exit, Predicate, Request, Schema } from 'effect';
import { GraphQL, GraphQLClient, GraphQLClientError, GraphQLGroup, GraphQLProtocol } from 'effect/graphql';
import type { ReadFailure, ReadTarget } from './fields.ts';
import { ReadNotFound, ReadResponseError, readFieldDescriptor } from './fields.ts';

export interface EntityFieldsRequest extends Request.Request<Record<string, unknown>, ReadFailure> {
	readonly target: ReadTarget;
	readonly fieldNames: readonly string[];
}
export const makeEntityFieldsRequest = Request.of<EntityFieldsRequest>();
type EntityFieldsRequestEntry = Request.Entry<EntityFieldsRequest>;

export interface RequestedEntity {
	readonly target: ReadTarget;
	readonly unionOfRequestedFieldNames: Set<string>;
	readonly requestEntries: EntityFieldsRequestEntry[];
}

export function groupRequestEntriesByEntity(
	requestEntries: readonly EntityFieldsRequestEntry[],
): RequestedEntity[] {
	const requestedEntitiesByIdentity = new Map<string, RequestedEntity>();
	for (const requestEntry of requestEntries) {
		const { target, fieldNames } = requestEntry.request;
		const entityIdentity = JSON.stringify([
			target.owner,
			target.repo,
			target.kind,
			target.kind === 'repository' ? null : target.number,
		]);
		let requestedEntity = requestedEntitiesByIdentity.get(entityIdentity);
		if (!requestedEntity) {
			requestedEntity = { target, unionOfRequestedFieldNames: new Set(), requestEntries: [] };
			requestedEntitiesByIdentity.set(entityIdentity, requestedEntity);
		}
		for (const fieldName of fieldNames) requestedEntity.unionOfRequestedFieldNames.add(fieldName);
		requestedEntity.requestEntries.push(requestEntry);
	}
	return [...requestedEntitiesByIdentity.values()];
}

export function failEveryRequestOfEntity(requestedEntity: RequestedEntity, failure: ReadFailure) {
	for (const requestEntry of requestedEntity.requestEntries) requestEntry.completeUnsafe(Exit.fail(failure));
}

function projectRestPropertyOntoReadField(fieldName: string, restPropertyValue: unknown) {
	if (fieldName === 'closed') {
		return restPropertyValue === 'closed' ? true : restPropertyValue === 'open' ? false : restPropertyValue;
	}
	if (fieldName === 'headRefName' || fieldName === 'baseRefName') {
		return Predicate.isObject(restPropertyValue) ? restPropertyValue.ref : undefined;
	}
	if (fieldName === 'body' && restPropertyValue === null) return '';
	return restPropertyValue;
}

type GraphQLResponseProblem = GraphQLClientError.GraphQLError;

export function completeEntityRequestsFromRecord(
	requestedEntity: RequestedEntity,
	entityRecord: unknown,
	recordSource: 'rest' | 'graphql',
	graphqlProblems: readonly GraphQLResponseProblem[] = [],
	entityPathInGraphqlResponse: readonly string[] = [],
) {
	return Effect.forEach(
		requestedEntity.requestEntries,
		(requestEntry) =>
			Effect.gen(function* () {
				const { fieldNames, target } = requestEntry.request;
				const problemsAffectingRequest = graphqlProblems.filter((problem) => {
					const problemPath = problem.path;
					if (!problemPath?.length) return true;
					for (
						let index = 0;
						index < Math.min(problemPath.length, entityPathInGraphqlResponse.length);
						index++
					) {
						if (problemPath[index] !== entityPathInGraphqlResponse[index]) return false;
					}
					return (
						problemPath.length <= entityPathInGraphqlResponse.length ||
						fieldNames.includes(String(problemPath[entityPathInGraphqlResponse.length]))
					);
				});
				if (problemsAffectingRequest.length) {
					if (
						problemsAffectingRequest.every(
							(problem) => problem.type === 'NOT_FOUND' || problem.extensions?.type === 'NOT_FOUND',
						)
					) {
						return yield* new ReadNotFound({ kind: target.kind });
					}
					return yield* new GraphQLClientError.GraphQLClientError({
						operation: 'GitHubReads',
						reason: new GraphQLClientError.ResponseError({
							errors: [problemsAffectingRequest[0], ...problemsAffectingRequest.slice(1)],
						}),
					});
				}
				if (entityRecord === null) {
					const problemsBlockingEntity = graphqlProblems.filter((problem) =>
						entityPathInGraphqlResponse.every((segment, index) => problem.path?.[index] === segment),
					);
					if (problemsBlockingEntity.length) {
						return yield* new GraphQLClientError.GraphQLClientError({
							operation: 'GitHubReads',
							reason: new GraphQLClientError.ResponseError({
								errors: [problemsBlockingEntity[0], ...problemsBlockingEntity.slice(1)],
							}),
						});
					}
					return yield* new ReadNotFound({ kind: target.kind });
				}
				if (!Predicate.isObject(entityRecord)) {
					return yield* new ReadResponseError({ message: 'GitHub omitted the requested object' });
				}
				const selectedFieldValues: Record<string, unknown> = {};
				for (const fieldName of fieldNames) {
					const descriptor = readFieldDescriptor(target.kind, fieldName);
					if (!descriptor) return yield* new ReadResponseError({ message: 'Unknown read field' });
					selectedFieldValues[fieldName] =
						recordSource === 'rest'
							? projectRestPropertyOntoReadField(fieldName, entityRecord[descriptor.restPropertyName])
							: entityRecord[fieldName];
				}
				return selectedFieldValues;
			}).pipe(
				Effect.exit,
				Effect.map((requestExit) => requestEntry.completeUnsafe(requestExit)),
			),
		{ discard: true },
	);
}

export function readEntitiesThroughOneGraphqlQuery(
	requestedEntities: readonly RequestedEntity[],
	graphqlProtocol: GraphQLProtocol.GraphQLProtocol['Service'],
) {
	const queryVariables: Record<string, string | number> = {};
	const variableDefinitions: string[] = [];
	const repositorySelectionsByIdentity = new Map<
		string,
		{ readonly responseAlias: string; readonly rootField: string; readonly selections: Set<string> }
	>();
	const responsePathByEntity = new Map<RequestedEntity, string[]>();
	for (const [entityIndex, requestedEntity] of requestedEntities.entries()) {
		const { owner, repo, kind } = requestedEntity.target;
		const repositoryIdentity = JSON.stringify([owner, repo]);
		let repositorySelection = repositorySelectionsByIdentity.get(repositoryIdentity);
		if (!repositorySelection) {
			const repositoryIndex = repositorySelectionsByIdentity.size;
			const ownerVariable = `o${repositoryIndex}`;
			const repositoryNameVariable = `r${repositoryIndex}`;
			queryVariables[ownerVariable] = owner;
			queryVariables[repositoryNameVariable] = repo;
			variableDefinitions.push(`$${ownerVariable}:String!`, `$${repositoryNameVariable}:String!`);
			repositorySelection = {
				responseAlias: `r${repositoryIndex}`,
				rootField: `repository(owner:$${ownerVariable},name:$${repositoryNameVariable})`,
				selections: new Set(),
			};
			repositorySelectionsByIdentity.set(repositoryIdentity, repositorySelection);
		}
		const requestedFieldNames = [...requestedEntity.unionOfRequestedFieldNames];
		if (requestedEntity.target.kind === 'repository') {
			for (const fieldName of requestedFieldNames) repositorySelection.selections.add(fieldName);
			responsePathByEntity.set(requestedEntity, [repositorySelection.responseAlias]);
		} else {
			const itemAliasAndVariable = `n${entityIndex}`;
			queryVariables[itemAliasAndVariable] = requestedEntity.target.number;
			variableDefinitions.push(`$${itemAliasAndVariable}:Int!`);
			repositorySelection.selections.add(
				`${itemAliasAndVariable}:${kind}(number:$${itemAliasAndVariable}){${requestedFieldNames.join(' ')}}`,
			);
			responsePathByEntity.set(requestedEntity, [repositorySelection.responseAlias, itemAliasAndVariable]);
		}
	}
	const repositoryRootSelections = [...repositorySelectionsByIdentity.values()].map(
		(selection) =>
			`${selection.responseAlias}:${selection.rootField}{${[...selection.selections].join(' ')}}`,
	);
	const batchedReadOperation = GraphQL.query('GitHubReads', {
		document: `query GitHubReads(${variableDefinitions.join(',')}){${repositoryRootSelections.join(' ')}}`,
		variables: Schema.Record(Schema.String, Schema.Union([Schema.String, Schema.Int])),
		result: Schema.Record(Schema.String, Schema.Unknown),
	});
	return Effect.gen(function* () {
		const graphqlClient = yield* GraphQLClient.make(GraphQLGroup.make(batchedReadOperation)).pipe(
			Effect.provideService(GraphQLProtocol.GraphQLProtocol, graphqlProtocol),
		);
		const partialResult = yield* graphqlClient.GitHubReads(queryVariables, { partial: true });
		const selectedResponsePaths = [...responsePathByEntity].flatMap(([requestedEntity, responsePath]) =>
			[...requestedEntity.unionOfRequestedFieldNames].map((fieldName) => [...responsePath, fieldName]),
		);
		const problemsWithAttributablePaths = partialResult.errors.map((problem) => {
			const reportedPath = problem.path;
			return reportedPath?.length &&
				!selectedResponsePaths.some((selectedPath) =>
					reportedPath.every((segment, index) => segment === selectedPath[index]),
				)
				? { ...problem, path: [] }
				: problem;
		});
		for (const [requestedEntity, responsePath] of responsePathByEntity) {
			const entityRecord = responsePath.reduce<unknown>(
				(responseValue, segment) =>
					Predicate.isObject(responseValue) ? responseValue[segment] : responseValue,
				partialResult.data,
			);
			yield* completeEntityRequestsFromRecord(
				requestedEntity,
				entityRecord,
				'graphql',
				problemsWithAttributablePaths,
				responsePath,
			);
		}
	}).pipe(
		Effect.catch((failure) =>
			Effect.sync(() => {
				for (const requestedEntity of requestedEntities) failEveryRequestOfEntity(requestedEntity, failure);
			}),
		),
	);
}
