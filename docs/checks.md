# Wait for pull request checks

Set `GITHUB_TOKEN` to a token that can read the pull request, check runs and commit statuses. Substitute the owner, repository and pull request number you want to monitor.

```ts
import { GitHub } from '@kjanat/effect-octokit';
import { waitForPullRequestChecks } from '@kjanat/effect-octokit/checks';
import { Effect } from 'effect';

const summary = await Effect.runPromise(
  waitForPullRequestChecks({ owner: 'kjanat', repo: 'effect-octokit', pull_number: 59 }).pipe(
    Effect.provide(GitHub.layerConfig()),
  ),
);
console.log(summary.sha, summary.successful);
```

## Interpret the result

Inspect `summary.checks` and `summary.statuses` to see which jobs ran. The client follows the PR head and keeps the newest commit status per context. It confirms the head SHA before returning. A successful result requires all commit statuses to succeed and every check to finish with `success`, `neutral` or `skipped`. Failed checks produce a completed summary with `successful: false`. Branch protection and jobs registered later can still affect mergeability.

## Bound the wait

Empty or pending results keep polling. Set `interval` and `timeout` to override the defaults of ten seconds and fifteen minutes. On `PullRequestChecksTimedOut`, inspect `lastObservation` with `Option.match`. A `None` means the first observation never completed. A `Some` contains the last SHA, checks and statuses, which can include empty arrays.

Interrupting the fiber stops polling and cancels in-flight requests. A [request failure](failures.md) ends the wait with a `GitHubError`.
