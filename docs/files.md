# Update a text file

This example commits a change to an existing `docs` branch. Set [`GITHUB_TOKEN`](authentication.md) to a credential with write access to repository contents. Set `REPO_OWNER` and `REPO_NAME` to a repository you can write to. The callback adds a heading only when the file is absent.

```ts
import { GitHub } from '@kjanat/effect-octokit';
import { updateTextFile } from '@kjanat/effect-octokit/files';
import { Config, Effect } from 'effect';

const initialize = Effect.gen(function* () {
  return yield* updateTextFile({
    owner: yield* Config.String('REPO_OWNER'),
    repo: yield* Config.String('REPO_NAME'),
    branch: 'docs',
    path: 'docs/notes.md',
    message: 'Add a notes page',
    content: ({ content }) => Effect.succeed(content ?? '# Notes\n'),
  });
});
const result = await Effect.runPromise(initialize.pipe(Effect.provide(GitHub.layerConfig())));
console.log(result.updated);
```

## Decide what to commit

The client reads the current UTF-8 text and SHA before writing. A 404 gives the callback `{ content: null, sha: null }`. Returning the same text skips the commit. Returning `null` deletes an existing file. If another writer updates the file first, read the new version before deciding whether to repeat your edit.

For a fixed replacement, pass a string as `content`. To edit existing text, return an Effect from the callback. Check `result.updated` before reading `result.response`. When the client skips a write, it returns `{ updated: false, deleted: false }`.
