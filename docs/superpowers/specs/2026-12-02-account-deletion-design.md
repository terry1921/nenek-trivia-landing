# Web account deletion

Status: browser-based approach approved by the user on 2026-12-02.

Add a Spanish `/delete-account/` page, linked from the footer and privacy policy, for existing Nenek Trivia users with Google sign-in.

## Approaches

Recommended: use Firebase's browser SDK with the existing Firebase project. This fits the static Jekyll site and mirrors Android's deletion sequence. It requires Firebase web configuration, an authorized hosting domain, and Realtime Database rules permitting users to remove their own `/honor/{uid}` entry.

Alternative: an authenticated server function that performs cleanup and Auth deletion. This offers server-managed retries but adds backend deployment and maintenance. Use it if current database rules or cleanup requirements make browser deletion unsuitable.

The user specified Google-only authentication, explicit permanent-deletion confirmation, and deletion of both leaderboard data and Firebase Authentication, and approved the browser-based approach.

## Proposed behavior

1. Explain what will be permanently deleted and let the user sign in with Google.
2. Show the signed-in account's email and require an unchecked confirmation checkbox before enabling permanent deletion. Provide sign-out to choose another account.
3. Reauthenticate with Google, verifying that the same Firebase UID remains active.
4. Await server acknowledgement of removal of `/honor/{uid}`; only then delete the Firebase Auth user.
5. Report success only after both operations complete. Prevent duplicate submissions and handle cancelled popups, missing configuration, network failures, and permission failures.
6. If leaderboard removal succeeds but Auth deletion fails, explain the partial result and allow retry. Never claim the two services form an atomic transaction.

Use the existing page layout and Spanish wording as implementation defaults. This flow does not erase data cached on Android devices or promise deletion of analytics/provider records. Signing in again after deletion can create a new Firebase account; explain that consequence in the page.

## Configuration and verification

Verify the Firebase web app configuration and database URL against project `nenek-trivia`. Check authorized domains and database rules without weakening access controls. Do not place service-account credentials in the website.

Verify cancellation, explicit confirmation, deletion ordering, retry after partial failure, and failure handling with meaningful automated tests using fake Firebase operations. Build the production site and inspect the rendered deletion page. Live deletion requires a dedicated test account; do not delete an existing real user's account as a test.

Deployment and live end-to-end validation are separate from local implementation and will be reported accurately.
