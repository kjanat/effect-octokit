# Changelog

## [Unreleased]

### Added

- GET and HEAD requests can expose redirects through `followRedirects: false` on the client or an individual call.
- `boundedErrorBody` from `@kjanat/effect-octokit/transport` limits error diagnostics by byte count and time.

### Fixed

- Apps sharing an installation token store now finish pending writes before invalidating the same token, even if the caller cancels the lookup.
- A delayed HTTP 304 response can no longer overwrite a newer entry in the same shared cache, even if the caller cancels a pending write or removal.
- Retries now back off when GitHub returns an expired rate limit reset time. Workflow failures report the delay for the requested attempt.
- The REST generator removes obsolete component files when regenerating a domain.

### Documentation

- The Cloudflare Workers example shows how to use `ctx.waitUntil` so a client disconnect cannot interrupt a key refresh shared with another request.
