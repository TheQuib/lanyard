# Security

Lanyard holds student names, IDs and photos, so security reports get priority.

## Reporting a problem

Please don't open a public issue. Use **Security → Report a vulnerability** on this
repository's GitHub page, which reaches the maintainer privately. Include what you found,
how to reproduce it, and which version you ran (bottom of the sidebar, or `/healthz`).

You'll get a reply within a week. Fixes ship as a patch release (for example 0.2.1), so
anyone pinned to `0.2` picks them up with `docker compose pull`.

## Supported versions

The latest release gets security fixes. Older releases don't: update to the newest patch of
your minor version, or the latest release.

## What's checked automatically

- Every push and pull request: dependency audit, new-dependency review, CodeQL code scanning,
  a secrets scan of the whole history, and a scan of the Docker image.
- Every Monday: the same checks again, plus a scan of the published `latest` image, so new
  advisories against unchanged code still show up.
- Dependabot opens pull requests for dependency, GitHub Actions and base image updates.
