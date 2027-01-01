# Vanterion GitHub Insights

A lightweight, read-only dashboard for exploring public GitHub profile data.

## Current scope

- Public profile details and follower count
- Public repository count
- Stars and forks summed from the fetched repository page
- Recently updated public repositories
- Recent public pull request activity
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

The unit suite uses Node.js built-in test runner and has no third-party dependency. Browser smoke tests use Playwright with Chromium; CI installs the runner and browser before executing them. The browser suite covers initial data rendering, username lookup, invalid input, API errors, a 320px viewport, and safe rendering of untrusted API text.

To run browser tests locally, install the runner and browser first:

```sh
npm install --no-save @playwright/test
npx playwright install chromium
npm run test:e2e
```

GitHub Actions runs syntax checks, unit tests, and browser tests for pushes and pull requests.

## Data and privacy

The dashboard uses the public GitHub REST API without an access token. It does not request private repository data, write to GitHub, store credentials, or send profile data to a separate backend. API responses are cached in memory for two minutes, with a bounded cache.

Unauthenticated GitHub API rate limits apply. The repository endpoint currently fetches the first 100 public repositories. The public repository count is taken from the profile endpoint, while star and fork totals are explicitly limited to the fetched repository page; they are not represented as account-wide totals when more than 100 repositories exist.

## Deployment

This is a static frontend at the moment. No production deployment or Cloudflare binding is configured yet.
