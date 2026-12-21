# Contributing to moyo.moe

## Issue and branch

1. Open an issue with background, checkable acceptance criteria and affected files. Apply the relevant type, area, priority and status labels. Get the owner's approval before implementation.
2. Start from master. Use one issue per branch and pull request. Use a branch such as `chore/check-output` and an English commit subject such as `chore(infra): check build output`.
3. Open an English pull request with `Closes #<issue number>` on the first line and fill out the [PR template](pull_request_template.md). For UI changes include desktop and phone screenshots. Use the repository owner's commit identity and omit attribution trailers.

## Verification and merge

- Install the lockfile with `npm ci`. Run `npm run check` for studio unit tests, production build, output verification and browser smoke tests. Run `node --test admin/test/functions.test.mjs` for the admin tests.
- Browser smoke tests use Microsoft Edge locally. Set `PLAYWRIGHT_CHANNEL=chromium` to use Playwright Chromium after installing it with `npx playwright install chromium`. CI installs Chromium and its Linux dependencies.
- Keep the pull request on the same branch through fixes. Wait for green checks and independent review before requesting a merge.
- The owner alone squash-merges into master, including Dependabot pull requests. Use pull requests for changes to master.

## Project requirements

- Keep the main site static with Astro and self-hosted fonts. Follow the [design rules](../docs/DESIGN.md) for contrast, motion, assets and bundle size. Keep the existing CSP, security headers and Cloudflare Access checks described in the [deployment guide](../docs/DEPLOY.md).
- Keep credentials and private personal data out of code, logs, issues and pull requests. Keep complete email addresses out of generated HTML. The local studio binds to loopback and protects writes with Host, Origin and the studio header checks.
- When editing site copy, check font coverage with `npm run fonts:check` and preserve paired Chinese and English pages. Logs remain Chinese only and drafts stay out of public builds.
