# Design records

The [upstream inventory](upstream/README.md) records observed behavior and the exact packages used to establish it. The [roadmap](roadmap/README.md) orders implementation work and defines completion. Put public decisions in the relevant source directory's contract. Keep release-specific facts and catalogues here so upgrading Octokit produces a reviewable diff.

The [compatibility report](compatibility.md) records the locked baseline and the boundaries that still need host verification.

The [public API contract](public-api.md) defines what callers see. The [acceptance criteria](../test/README.md) specify how to verify each guarantee. Avoid executable fixtures, generated clients and build configuration in the research records.
