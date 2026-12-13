import {
	Array as Arr,
	Context,
	Effect,
	Layer,
	Predicate,
	RequestResolver,
	Schema,
	Semaphore,
	Stream,
} from 'effect';
import { GraphQLClientError, GraphQLProtocol } from 'effect/graphql';
import { Headers } from 'effect/http';
import type { GitHubOptions, Secret } from '../index.ts';
import { GitHub } from '../index.ts';
import type { Field, Kind, Numbered, ReadFailure, ReadTarget, Repo } from './fields.ts';
import {
	decodeSelectedReadFields,
	InvalidRead,
	ReadNotFound,
	ReadTargetSchema,
	readFieldDescriptor,
	readModelSchemasByEntityKind,
	selectedFieldNamesSchemaByEntityKind,
} from './fields.ts';
import { readCredentialModeOf } from './identity.ts';
import { abortWhenReadRequesterIsInterrupted, runUntilEveryReadRequesterIsInterrupted } from './lifetime.ts';
import type { QueryRead } from './operations.ts';
import { makeQueryRead } from './operations.ts';
import type { EntityFieldsRequest, RequestedEntity } from './plan.ts';
import {
	completeEntityRequestsFromRecord,
	failEveryRequestOfEntity,
	groupRequestEntriesByEntity,
	makeEntityFieldsRequest,
	readEntitiesThroughOneGraphqlQuery,
} from './plan.ts';

export type { Field, Model, ReadFailure } from './fields.ts';
export { InvalidRead, ReadNotFound, ReadResponseError } from './fields.ts';
export interface ReadOptions {
	readonly maxBatchSize?: number;
	readonly concurrency?: number;
}
type GitHubService = GitHub['Service'];

function headersFromResponseHeaderRecord(responseHeaders: Record<string, unknown>) {
	return Headers.fromInput(
		Object.fromEntries(
			Object.entries(responseHeaders)
				.filter(
					(header): header is [string, string | number] =>
						Predicate.isString(header[1]) || Predicate.isNumber(header[1]),
				)
				.map(([name, value]) => [name, String(value)]),
		),
	);
}

function graphqlProtocolThroughGitHubClient(
	github: GitHubService,
): GraphQLProtocol.GraphQLProtocol['Service'] {
	const restBaseUrl = github.request.endpoint.DEFAULTS.baseUrl;
	const enterpriseGraphqlUrl = restBaseUrl.replace(/\/api\/v3\/?$/, '/api/graphql');
	return GraphQLProtocol.GraphQLProtocol.of({
		execute: (graphqlRequest) =>
			github
				.request({
					method: 'POST',
					url: enterpriseGraphqlUrl === restBaseUrl ? '/graphql' : enterpriseGraphqlUrl,
					query: graphqlRequest.query,
					operationName: graphqlRequest.operationName,
					variables: graphqlRequest.variables,
				})
				.pipe(
					Effect.map((response) => ({
						body: response.data,
						status: response.status,
						headers: headersFromResponseHeaderRecord(response.headers),
					})),
					Effect.mapError(
						(failure) =>
							new GraphQLClientError.TransportError({
								description: 'GitHub GraphQL transport failed',
								cause: failure,
								...('status' in failure ? { status: failure.status } : {}),
								...('headers' in failure && Predicate.isObject(failure.headers)
									? { headers: headersFromResponseHeaderRecord(failure.headers) }
									: {}),
							}),
					),
				),
		subscribe: () =>
			Stream.fail(
				new GraphQLClientError.TransportError({
					description: 'The GitHub reads transport accepts queries only',
					fatal: true,
				}),
			),
	});
}

function readEntityThroughRest(github: GitHubService, requestedEntity: RequestedEntity) {
	const { target } = requestedEntity;
	const response =
		target.kind === 'repository'
			? github.request('GET /repos/{owner}/{repo}', { owner: target.owner, repo: target.repo })
			: target.kind === 'issue'
				? github.request('GET /repos/{owner}/{repo}/issues/{issue_number}', {
						owner: target.owner,
						repo: target.repo,
						issue_number: target.number,
					})
				: github.request('GET /repos/{owner}/{repo}/pulls/{pull_number}', {
						owner: target.owner,
						repo: target.repo,
						pull_number: target.number,
					});
	return Effect.gen(function* () {
		const { data } = yield* response;
		if (target.kind === 'issue' && Predicate.isObject(data) && 'pull_request' in data) {
			return yield* new ReadNotFound({ kind: target.kind });
		}
		yield* completeEntityRequestsFromRecord(requestedEntity, data, 'rest');
	}).pipe(
		Effect.catch((failure) =>
			Effect.sync(() =>
				failEveryRequestOfEntity(
					requestedEntity,
					failure._tag === 'HttpError' && failure.status === 404
						? new ReadNotFound({ kind: target.kind })
						: failure,
				),
			),
		),
	);
}

const decodeReadTarget = Schema.decodeUnknownEffect(ReadTargetSchema);

type ReadSelectedFields = (
	kind: Kind,
	coordinates: Repo | Numbered,
	fieldNames: ReadonlyArray<string>,
) => Effect.Effect<Record<string, unknown>, ReadFailure>;

function bindReadsOfEveryEntityKind(query: QueryRead, readSelectedFields: ReadSelectedFields) {
	return {
		query,
		repository: <const SelectedField extends Field<'repository'>>(
			coordinates: Repo,
			fieldNames: readonly [SelectedField, ...SelectedField[]],
		) =>
			readSelectedFields('repository', coordinates, fieldNames).pipe(
				Effect.flatMap(decodeSelectedReadFields(readModelSchemasByEntityKind.repository, fieldNames)),
			),
		issue: <const SelectedField extends Field<'issue'>>(
			coordinates: Numbered,
			fieldNames: readonly [SelectedField, ...SelectedField[]],
		) =>
			readSelectedFields('issue', coordinates, fieldNames).pipe(
				Effect.flatMap(decodeSelectedReadFields(readModelSchemasByEntityKind.issue, fieldNames)),
			),
		pullRequest: <const SelectedField extends Field<'pullRequest'>>(
			coordinates: Numbered,
			fieldNames: readonly [SelectedField, ...SelectedField[]],
		) =>
			readSelectedFields('pullRequest', coordinates, fieldNames).pipe(
				Effect.flatMap(decodeSelectedReadFields(readModelSchemasByEntityKind.pullRequest, fieldNames)),
			),
	};
}
type Reads = ReturnType<typeof bindReadsOfEveryEntityKind>;

export class GitHubReads extends Context.Service<GitHubReads, Reads>()('@kjanat/effect-octokit/GitHubReads') {
	static layer(options: ReadOptions = {}) {
		return Layer.effect(
			GitHubReads,
			Effect.gen(function* () {
				const github = yield* GitHub;
				const readCredentialMode = readCredentialModeOf(github);
				const maximumEntitiesPerGraphqlQuery = options.maxBatchSize ?? 10;
				const maximumConcurrentTransportRequests = options.concurrency ?? 2;
				if (
					!Number.isSafeInteger(maximumEntitiesPerGraphqlQuery) ||
					maximumEntitiesPerGraphqlQuery < 1 ||
					maximumEntitiesPerGraphqlQuery > 50 ||
					!Number.isSafeInteger(maximumConcurrentTransportRequests) ||
					maximumConcurrentTransportRequests < 1 ||
					maximumConcurrentTransportRequests > 16
				) {
					return yield* new InvalidRead({
						message: 'maxBatchSize must be 1–50 and concurrency must be 1–16',
					});
				}
				const transportConcurrencyPermits = yield* Semaphore.make(maximumConcurrentTransportRequests);
				const unthrottledGraphqlProtocol = graphqlProtocolThroughGitHubClient(github);
				const graphqlProtocol = {
					...unthrottledGraphqlProtocol,
					execute: (graphqlRequest: Parameters<typeof unthrottledGraphqlProtocol.execute>[0]) =>
						transportConcurrencyPermits.withPermit(unthrottledGraphqlProtocol.execute(graphqlRequest)),
				};
				const query = makeQueryRead(
					graphqlProtocol,
					maximumEntitiesPerGraphqlQuery,
					readCredentialMode === 'token',
				);
				const entityFieldsResolver = RequestResolver.make<EntityFieldsRequest>((requestEntries) => {
					const transportRequests: Effect.Effect<void>[] = [];
					const entitiesReadableThroughGraphql: RequestedEntity[] = [];
					for (const requestedEntity of groupRequestEntriesByEntity(requestEntries)) {
						if (
							readCredentialMode === 'token' &&
							[...requestedEntity.unionOfRequestedFieldNames].every(
								(fieldName) =>
									readFieldDescriptor(requestedEntity.target.kind, fieldName)?.selectableThroughGraphql,
							)
						) {
							entitiesReadableThroughGraphql.push(requestedEntity);
						} else {
							transportRequests.push(
								runUntilEveryReadRequesterIsInterrupted(
									requestedEntity.requestEntries,
									transportConcurrencyPermits.withPermit(readEntityThroughRest(github, requestedEntity)),
								),
							);
						}
					}
					for (const entitiesOfOneQuery of Arr.chunksOf(
						entitiesReadableThroughGraphql,
						maximumEntitiesPerGraphqlQuery,
					)) {
						transportRequests.push(
							runUntilEveryReadRequesterIsInterrupted(
								entitiesOfOneQuery.flatMap((requestedEntity) => requestedEntity.requestEntries),
								readEntitiesThroughOneGraphqlQuery(entitiesOfOneQuery, graphqlProtocol),
							),
						);
					}
					return Effect.all(transportRequests, {
						concurrency: maximumConcurrentTransportRequests,
						discard: true,
					});
				}).pipe(RequestResolver.batchN(readCredentialMode === 'dynamic' ? 1 : 1000));
				const readSelectedFields: ReadSelectedFields = (kind, coordinates, fieldNames) =>
					Effect.gen(function* () {
						const target: ReadTarget = yield* decodeReadTarget({
							kind,
							owner: coordinates.owner,
							repo: coordinates.repo,
							...('number' in coordinates ? { number: coordinates.number } : {}),
						});
						const selectedFieldNames = yield* Schema.decodeUnknownEffect(
							selectedFieldNamesSchemaByEntityKind[kind],
						)(fieldNames);
						return { target, fieldNames: [...new Set(selectedFieldNames)] };
					}).pipe(
						Effect.mapError((schemaError) => new InvalidRead({ message: schemaError.message })),
						Effect.flatMap((request) =>
							abortWhenReadRequesterIsInterrupted(
								Effect.request(makeEntityFieldsRequest(request), entityFieldsResolver),
							),
						),
					);
				return GitHubReads.of(bindReadsOfEveryEntityKind(query, readSelectedFields));
			}),
		);
	}
	static layerToken(token: Secret, client?: GitHubOptions, options?: ReadOptions) {
		return GitHubReads.layer(options).pipe(Layer.provide(GitHub.layerToken(token, client)));
	}
}
