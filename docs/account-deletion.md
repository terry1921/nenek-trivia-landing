# Web account deletion

The Spanish page is `/delete-account/`, linked from the footer and privacy policy. It supports Google sign-in only. Firebase loads on this route, leaving the homepage free of the Firebase SDK bundle.

## Configuration

The client fetches `/__/firebase/init.json` from Firebase Hosting and checks that it belongs to project `nenek-trivia` and includes an API key, auth domain, and database URL. Configuration failure hides the controls and displays the support email. No Admin SDK or service account belongs in the browser.

The live endpoint was checked during implementation and supplied project `nenek-trivia`, auth domain `nenek-trivia.firebaseapp.com`, and database URL `https://nenek-trivia.firebaseio.com`. Live authorized domains and database rules could not be retrieved through the Firebase connector.

Before release, verify in Firebase Console:

1. Google sign-in is enabled for the project.
2. The deployed site's hostname is in Authentication → Settings → Authorized domains. Add each custom/preview hostname you intend to use; do not include protocol or port.
3. Realtime Database rules permit a user to delete `/honor/{their-own-uid}` while denying deletion of anyone else's entry. Existing ancestor grants must also be checked. Do not replace existing rules with a broad authenticated-user write grant.
4. If App Check enforcement is enabled for Realtime Database or Authentication, configure the web app's App Check provider before release. This implementation does not initialize App Check.

Plain Jekyll or `npm run serve:dist` does not provide the reserved configuration endpoint and will show the unavailable state. Use Firebase Hosting's local server/emulator for manual integration checks. Use mocked configuration and fake Firebase operations for automated checks; do not silently fall back to production credentials during local tests.

## Deletion behavior

Authentication uses session persistence. The page displays the selected email and an unchecked confirmation checkbox. Each deletion attempt reauthenticates the same UID with Google, awaits the database server's acknowledgement of `/honor/{uid}` removal, then deletes the Firebase Authentication account. Controls are disabled during an attempt, and confirmation resets afterward.

The operations are not atomic. If Auth deletion fails after ranking cleanup, the page reports partial completion and permits retry. A cancelled retry continues to show the partial-cleanup warning. The Auth account is preserved if ranking deletion fails. Closing the page before completion can leave only part of the work done; keep it open until a result appears. Another active app session can write leaderboard data again before Auth deletion completes, so verify that use case before promising stronger server-side guarantees.

Google sign-in can register a new Firebase account when someone chooses a Google account that has never used Nenek Trivia. The page asks users to choose their existing account and explains this consequence. Restricting authentication to existing users requires a server-side sign-in policy.

The web flow does not delete the Google account, Android-local data, or provider diagnostic records. Signing into Nenek Trivia again after deletion can create a new account.

## Validation

Run `npm test` under Node 26. Tests cover deletion ordering, server acknowledgement, explicit consent, UID changes, popup cancellation, permission failures, concurrent attempts, partial cleanup and retry, and rendered controls using jsdom. Node's module-mocking API is experimental and requires the flag included in the test script.

Run `npm run build` using the Ruby version in `.ruby-version` (3.4.12). The implementation was built with that Ruby on PATH. Existing oversized-image warnings remain.

Browser QA used Playwright with headless Chrome because the Browser plugin was unavailable. On the built site at `http://127.0.0.1:4173`, mocked public configuration enabled the real SDK's signed-out state. Verified desktop 1280×900 and mobile 390×844 layout, no horizontal overflow, sign-in readiness, unavailable configuration state, footer navigation, and no uncaught page errors. No live Google sign-in or user deletion was performed.

Before publishing, use a dedicated test account to verify Google popup completion/cancellation, database permissions, actual leaderboard removal, and actual Auth deletion. Do not test against an existing real user's account.

Firebase's umbrella npm package also installs unused Firestore Node dependencies. The package override updates its transitive `@grpc/grpc-js` within major version 1 to avoid the advisories affecting versions below 1.13.6; Firestore/gRPC are not imported by this page. Existing unrelated development-dependency audit findings are outside this change.

References: [Firebase user deletion](https://firebase.google.com/docs/auth/web/manage-users#delete_a_user), [Hosting configuration endpoint](https://firebase.google.com/docs/hosting/reserved-urls), [Realtime Database writes and completion](https://firebase.google.com/docs/database/web/read-and-write).
