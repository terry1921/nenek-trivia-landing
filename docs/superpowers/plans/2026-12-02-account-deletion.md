# Account Deletion Implementation Plan

> Execute in this session using executing-plans and test-driven-development.

**Goal:** Google-only web account deletion with explicit confirmation and leaderboard cleanup.
**Architecture:** Lazy-load the Firebase browser SDK on `/delete-account/`. Load public configuration from Firebase Hosting; run reauthentication, acknowledged `/honor/{uid}` removal, then Auth deletion in that order.
**Tech Stack:** Jekyll, Webpack, Firebase modular SDK, Node test runner.
**Spec:** `docs/superpowers/specs/2026-12-02-account-deletion-design.md` (approved).

## Global constraints

Spanish UI, Google only, same-UID checks, no success until both removals complete. No automatic live-account testing or deployment.

## Review focus

Cancelled or blocked popup: no writes. Account change: abort. Database denial: preserve Auth. Auth failure after cleanup: report partial result and allow retry. Missing configuration: disable controls with contact information.

### Task 1: Deletion orchestration

- [x] Add `tests/account-deletion.test.mjs` exercising explicit consent, missing user, ordered acknowledgement, cancellation, UID changes, partial failure, retries, and concurrent attempts.
- [x] Run the core test file and observe missing implementation failure.
- [x] Implement `createAccountDeletion` in `_src/account-deletion-flow.mjs`, consuming injected Firebase operations and exposing `deleteAccount({uid, confirmed})`.
- [x] Run tests and verify all assertions pass.

### Task 2: Page and Firebase integration

- [x] Add `delete-account.html`, `_src/account-deletion.mjs`, scoped styles, and lazy loading from `_src/index.js`.
- [x] Use session-scoped Google authentication; show email and require fresh consent and reauthentication. Disable controls while busy and show accessible progress/errors.
- [x] Add footer/privacy links and operational documentation for configuration, authorized domains, rules, and live QA.
- [x] Run unit tests, production build, inspect rendered page and diff.

## Execution record

Working in the supplied development checkout; preserve existing files and leave changes uncommitted for review. Firebase connector cannot retrieve web config or rules; use Hosting's public init endpoint and document live validation limits.

Completed: 18 tests pass, production build succeeds with Ruby 3.4.12, browser checks pass at desktop/mobile sizes, independent review found no concrete issues, and production dependency audit reports zero vulnerabilities. CLI and connector attempts to read live rules failed; no deployment or live account deletion was performed. Existing development-dependency audit findings and image-size warnings remain.
