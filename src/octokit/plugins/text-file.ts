import type { ContentUpdateFunction, Options, Response } from '@octokit/plugin-create-or-update-text-file';
import { composeCreateOrUpdateTextFile } from '@octokit/plugin-create-or-update-text-file';
import { Effect } from 'effect';
import { withCallback } from '../../effect/execution/index.ts';
import { GitHub } from '../../index.ts';

type FileState = Parameters<ContentUpdateFunction>[0];
export type TextFileOptions<E = never, R = never> = Omit<Options, 'content'> & {
	content: string | null | ((file: FileState) => Effect.Effect<string | null, E, R>);
};

export const updateTextFile = Effect.fn('GitHub.updateTextFile')(function* <E = never, R = never>(
	options: TextFileOptions<E, R>,
) {
	const client = yield* GitHub;
	const raw = yield* client.use((client) => client);
	return yield* withCallback<Response, E, R>((signal, invoke) => {
		const { content, ...rest } = options;
		const input = {
			...rest,
			request: { signal },
			content: typeof content === 'function' ? (file: FileState) => invoke(() => content(file)) : content,
		};
		return composeCreateOrUpdateTextFile(raw, input);
	});
});
