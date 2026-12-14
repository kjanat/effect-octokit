import { Effect, Option, Predicate, Stream } from 'effect';
import type { GitHubClient, GitHubRequestOptions, GitHubResponse } from './model.ts';
import { GitHubError } from './model.ts';

function nextPage(response: GitHubResponse<unknown>) {
	const link = response.headers.link?.match(/<([^<>]+)>\s*;\s*rel="?next"?(?:[,;\s]|$)/i)?.[1];
	if (link) return new URL(link, response.url).href;
	const data = response.data;
	if (
		Predicate.isObject(data) &&
		Predicate.hasProperty(data, 'total_commits') &&
		Predicate.isNumber(data.total_commits)
	) {
		const url = new URL(response.url);
		const page = Number(url.searchParams.get('page') ?? '1');
		const perPage = Number(url.searchParams.get('per_page') ?? '250');
		if (
			Number.isSafeInteger(page) &&
			page > 0 &&
			Number.isSafeInteger(perPage) &&
			perPage > 0 &&
			page * perPage < data.total_commits
		) {
			url.searchParams.set('per_page', String(perPage));
			url.searchParams.set('page', String(page + 1));
			return url.href;
		}
	}
	return undefined;
}

function pageItems(data: unknown) {
	if (Array.isArray(data)) return data;
	if (!Predicate.isObject(data)) return undefined;
	if (Predicate.hasProperty(data, 'items') && Array.isArray(data.items)) return data.items;
	if (Predicate.hasProperty(data, 'commits') && Array.isArray(data.commits)) return data.commits;
	return Object.values(data).find(Array.isArray);
}

export function pagination(raw: GitHubClient['raw']): Pick<GitHubClient, 'pages' | 'items'> {
	function pages<A>(route: string, parameters?: object, policy?: GitHubRequestOptions) {
		return Stream.suspend(() => {
			const visited = new Set<string>();
			const headers =
				parameters && Predicate.hasProperty(parameters, 'headers') ? parameters.headers : undefined;
			return Stream.paginate(undefined as string | undefined, (next) =>
				Effect.gen(function* () {
					const response = yield* next
						? raw<A>(`GET ${next}`, { headers }, policy)
						: raw<A>(route, { ...parameters }, policy);
					visited.add(response.url);
					const following = yield* Effect.try({
						try: () => nextPage(response),
						catch: () => new GitHubError({ message: 'Invalid pagination link' }),
					});
					if (following && visited.has(following))
						return yield* new GitHubError({ message: 'Repeated pagination link' });
					return [[response], Option.fromNullishOr(following)] as const;
				}),
			).pipe(
				Stream.catchIf(
					(failure) =>
						visited.size === 0 && route === 'GET /repos/{owner}/{repo}/commits' && failure.status === 409,
					() => Stream.empty,
				),
			);
		});
	}
	function items<A>(route: string, parameters?: object, policy?: GitHubRequestOptions) {
		return pages(route, parameters, policy).pipe(
			Stream.flatMap(({ data }) => {
				const values: readonly A[] | undefined = pageItems(data);
				return values
					? Stream.fromIterable(values)
					: Stream.fail(new GitHubError({ message: 'Expected a list in the GitHub response' }));
			}),
		);
	}
	return { pages, items };
}
