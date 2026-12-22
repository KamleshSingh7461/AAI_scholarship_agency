# University app

Android and iPhone app for partner universities, on the same API as the university side of the web portal. The server decides what each person may do; the app only hides what would be refused.

- Sign in with the phone number or confirmed email of a university login. Alumni Connect India makes the head's login; the head adds colleagues and their duties under Team.
- The app locks after 2 minutes in the background, and when it starts. The phone must have a screen lock.
- Push messages never contain a name, number or ID detail. The wording is in `services/notification-service/src/staff-push.ts`.

## Shared code

`@/…` is looked up in this app's `src` first, then in `../staff-mobile/src`. So the two apps share sign-in, phone lock, design and lists, and this app overrides what differs: `lib/app-info.ts` (names and texts) and `lib/rules.ts` (who may use it, tabs, push targets). Screens that are the same are one-line files in `app/`. Check both apps after a change to shared code. Shared code must import those two files as `@/lib/…`.

## Run locally

Start the services first. Then:

    EXPO_PUBLIC_API_URL=http://<computer's address>:8080 npx expo start

In a browser (layout checks only: no phone lock, no push, signed out on reload):

    node ../staff-mobile/scripts/web-dev-proxy.mjs
    EXPO_PUBLIC_WEB_API_URL=http://localhost:8799 npx expo start --web

## Before the first build

- Create its own Expo project: `npx eas init` adds the id to `app.json`. Push needs it.
- Add the Google (FCM) and Apple (APNs) push keys to that project.
- Raise `AUTH_UNIVERSITY_APP_MIN_VERSION` on the server to stop old versions.
