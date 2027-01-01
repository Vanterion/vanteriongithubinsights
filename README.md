# Vanterion GitHub Insights

A lightweight, read-only dashboard for exploring public GitHub profile data.

## Current scope

- Public profile details and follower count
- Public repository count, stars and forks
- Recently updated public repositories
- Public pull request activity
- Loading, empty, timeout and API error states
- Responsive layout and reduced-motion support

## Run locally

Requires Node.js 20 or newer.

```sh
npm test
npx serve .
```

Open the local URL printed by the static file server.

## Tests

The test suite uses Node.js built-in test runner; no third-party test dependency is required.

## Data and privacy

The dashboard uses the public GitHub REST API without an access token. It does not request private repository data, write to GitHub, store credentials, or send profile data to a separate backend. API responses are cached in memory for two minutes per page session.

Unauthenticated GitHub API rate limits apply. The current repository list is fetched from the first 100 public repositories returned by GitHub. Private activity and authenticated Actions data are intentionally out of scope until a secure GitHub App or OAuth flow is configured.

## Deployment

This is a static frontend at the moment. No production deployment or Cloudflare binding is configured yet.
