# Staff app

Android and iPhone app for the team, on the same API as the staff web portal. The server decides what each role may do; the app only hides what would be refused.

- Sign in with the phone number or confirmed email of a staff account.
- The app locks after 2 minutes in the background, and when it starts. The phone must have a screen lock.
- ID checks need a phone that an admin approved (Staff phones, in the app or under Settings in the web portal).
- Push messages never contain a name, number or ID detail. The wording is in `services/notification-service/src/staff-push.ts`.

## Run locally

Start the services first. Then:

    EXPO_PUBLIC_API_URL=http://<computer's address>:8080 npx expo start

In a browser (layout checks only: no phone lock, no push, signed out on reload):

    node scripts/web-dev-proxy.mjs
    EXPO_PUBLIC_WEB_API_URL=http://localhost:8799 npx expo start --web

## Before the first build

- Create the Expo project in the company's account: `npx eas init` adds its id to `app.json`. Push needs it.
- Add the Google (FCM) and Apple (APNs) push keys to that project, and set `PUSH_PROVIDER=expo` on the server.
- Raise `AUTH_STAFF_APP_MIN_VERSION` on the server to stop old versions.
