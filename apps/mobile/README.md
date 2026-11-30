# Alumni Connect India — athlete app (`@aci/mobile`)

Expo (React Native + TypeScript, Expo Router) app for athletes and the public. Android first; the code also runs on iOS.
Staff and university users keep using the web portals.

What it does today:

Public, no login (same API as the website):

- **Home**: what the service is, how it works, live numbers (`/catalog/stats`), a few open scholarships and partner
  universities, why athletes trust the process, and links to fees/FAQs/about, guides (website) and contact.
- **Scholarships**: search and sport filter (`/catalog/programs?q=&sport=`), detail per programme
  (`/catalog/programs/:id`) with who pays each part.
- **Universities**: list (`/catalog/universities`) and a page per university with photos, highlights, facilities, sports,
  contact details and its open scholarships (`/catalog/universities/:slug`, `/catalog/programs?university=`).
- **About and fees**, **Contact and support** (call, email, WhatsApp if `EXPO_PUBLIC_SUPPORT_WHATSAPP` is set, grievance
  officer). Privacy, terms, refund policy and pricing open the website pages, so there is one copy of the legal text.
- **Account deletion request** (Contact screen and My scholarship tab): a pre-filled email to support. App stores require
  an in-app way to start deletion; there is no self-service delete API yet.

Athletes (after login):

- **Log in**: mobile number, then a 6-digit code by WhatsApp (default) or SMS (`/auth/otp/request`, `/auth/otp/verify`,
  audience `student`, so a new number gets an athlete account). Only `ATHLETE` accounts can use the app.
- **My scholarship** tab: profile name, athlete ID and review status (`/athletes/me`), what still needs doing (profile,
  signatures, renewals), the active award (`/awards/mine`), pending agreements (`/esign/envelopes/mine`) and every
  application with its status (`/applications/mine`). Pull down to refresh.
- **Athlete profile** (`app/profile/`): the 4 sign-up steps as separate screens (personal, academic, sports,
  documents, references), what is still missing, and submit for review (`PUT /athletes/me/*`,
  `POST /athletes/me/submit`). Read-only once submitted, as on the web.
- **Documents**: upload from the camera, photos or files (`POST /documents/uploads` presigned POST, then
  `/documents/:id/complete`); photos are converted to JPEG and resized because iPhones shoot HEIC, which the server does
  not accept. Also lists signed agreements and GST tax invoices (`/documents/:id/url`).
- **Apply** (`app/apply/[programId].tsx`): same rules as the portal (profile submitted or verified, programme open, no
  live application already). Shows the fee summary and the admin-fee consent terms from
  `GET /applications/mine/consent`, asks for a parent/guardian name for under-18s, then `POST /applications/mine`.
- **Application** (`app/application/[id].tsx`): progress, timeline, scholarship facts, tax invoice, withdraw
  (`POST /applications/mine/:id/withdraw`).
- **Agreements** (`app/agreements/`): list of agreements to sign and signed copies (`/esign/envelopes/mine`); reading
  and signing in the app (`/mine/:id`, `/session`, `/otp`, `/sign`, `/decline`): the full text as a formatted document,
  typed name(s) (guardian too for under-18s), consent, and a one-time code to the signer's phone (INAPP provider).
- **Payments** (`src/payments/`, `app/payment/`, `app/payments/`, `app/receipt/`): "Pay" creates the order
  (`POST /applications/mine/:id/pay` or `/agency-fee/pay`) and opens the gateway's own checkout in an in-app web view
  (mock, Razorpay checkout.js, Cashfree JS SDK or PayU form, whichever the server uses). UPI app links (GPay, PhonePe,
  Paytm) are handed to the phone. Every gateway ends on the portal's `/payments/return`; the app stops there and calls
  `POST /payments/:id/verify` (polling while the bank confirms), so nothing the phone reports is trusted. Payment
  history (`/payments/mine`) and receipts (`/payments/:id/receipt`, shareable).
- **Yearly renewals** (`app/renewals/`): each year after the first (`GET /renewals/mine`) with its countdown, grace
  deadline and three steps; annual registration (`POST /renewals/:yearId/registration`: enrolment + policy
  confirmation, course, semester, result, bonafide upload), then signing the two renewal agreements in the app.

- **Eligibility** (`src/lib/eligibility.ts`): "You’re eligible" / why not, on every card and scholarship page, and an
  "Eligible for me" filter. Same age, gender and sport rules the server applies when an application is submitted.
- **Saved scholarships and deadline reminders** (`src/lib/shortlist.tsx`, on the phone, no account needed): heart on
  cards, "Saved" filter, "Your shortlist" on Home with days left; "Remind me" schedules local notifications 7 days and
  1 day before the closing date (9 AM), tapping one opens the scholarship. Share button on each scholarship.

The whole athlete journey now runs in the app; "Open the athlete portal" stays as an optional link.

## Run it

Needs Node 22+ and the **Expo Go** app on an Android phone (Play Store), or an Android emulator.

```powershell
npm install -w @aci/mobile
```

```powershell
npm run start -w @aci/mobile
```

Scan the QR code with Expo Go. The phone and the computer must be on the same Wi-Fi, and Windows Firewall must allow
Node.js on private networks (port 8081). If that cannot work, `npx expo start --tunnel` inside `apps/mobile` goes
through Expo's servers instead, but it needs `npx expo login` first. Press `a` in the terminal to open an Android
emulator instead (needs Android Studio).

On Windows PowerShell, if `npx` fails with "running scripts is disabled on this system", use `npx.cmd` (and `npm.cmd`)
instead; no policy change is needed.

The app talks to the live API (`https://api.interested.alumniindia.com`). To point it somewhere else, for example a local
stack, create `apps/mobile/.env.local`:

```
EXPO_PUBLIC_API_URL=http://192.168.1.20:8080
EXPO_PUBLIC_ATHLETE_PORTAL_URL=http://192.168.1.20:3001
```

(Use your computer's LAN address, not `localhost`: on the phone `localhost` is the phone.)

Checks:

```powershell
npm run typecheck -w @aci/mobile
```

## Design

Same "race-day programme" look as the athlete portal and public site (`packages/web-shared/src/programme.css`):
warm paper and ink, the brand red as the running track, green accent; Archivo for text, Archivo Narrow bold uppercase
for headlines (`Display`), IBM Plex Mono small caps for labels (`Eyebrow`); 3 to 8 pt corners.

- Tokens: `src/ui/theme.ts`. Text: always use `Text` / `TextInput` from `src/ui/text.tsx` (it maps `fontWeight` to the
  right Archivo file; Android ignores fontWeight on custom fonts).
- Building blocks: `src/ui/components.tsx` (Button, Card, Badge, Notice, Row, NavRow, Loader, EmptyState, Splits),
  `src/ui/cards.tsx` (race-bib scholarship card, university card, seats meter), `src/ui/form.tsx`, `src/ui/toast.tsx`
  (toasts and haptics).
- Motion: `src/ui/motion.tsx` (Reanimated): spring press (`PressableScale`), staggered entrances (`Reveal`),
  count-up numbers, shimmer placeholders, snapping `Carousel` with page dots. All respect the phone's Reduce motion
  setting. Home adds a parallax campus photo and a top bar that fills in on scroll. Reanimated/Worklets are pinned
  with root `overrides` so expo-router cannot pull a second copy (Expo Go ships one native version).
- Touch targets are at least 44 pt; headlines cap font scaling at 125% so large accessibility text does not break them.

### Previewing in a desktop browser

Useful for quick layout checks of the public screens (login needs a real phone for the code):

```powershell
node apps/mobile/scripts/web-dev-proxy.mjs
```

```powershell
npx.cmd expo start apps/mobile --web --port 8082
```

with `EXPO_PUBLIC_WEB_API_URL=http://localhost:8788` in `apps/mobile/.env.local`. The proxy exists only because the
live API does not allow browser calls from localhost; phones do not need it.

## How login sessions work

- The access token (15 minutes) lives only in memory.
- The refresh token (30 days, rotated on every use) is kept in the device's secure storage (`expo-secure-store`:
  Android Keystore / iOS Keychain). The app sends `x-aci-client: mobile`; auth-service then returns the refresh token in
  the response body instead of setting a browser cookie, and takes it back in the body on `/auth/refresh` and
  `/auth/logout`.
- **Until that auth-service change is deployed**, the live server sets its usual httpOnly cookie instead. The app then
  falls back to the phone's native cookie store and refreshes with `x-aci-client: web`, so login still works and stays
  signed in; the token just is not in the encrypted store. Nothing in the app needs to change when the server is updated:
  the next login switches to secure storage.

## Layout

```
app/                 Expo Router screens
  _layout.tsx        providers + stack (tabs, login modal, programme detail)
  (tabs)/index.tsx   public scholarships list
  (tabs)/me.tsx      athlete home (logged out: prompt to log in)
  login.tsx          mobile number + OTP
  programme/[id].tsx programme detail
  profile/           sign-up hub, one screen per step, documents
src/lib/upload.ts    pick (camera / photos / files), convert, upload, open documents
src/profile/         shared lists, upload row, step layout
src/lib/api.ts       typed gateway client, token refresh (single-flight), OTP calls
src/lib/types.ts     response shapes (status unions from @aci/contracts)
src/auth/            session restore on launch, sign in/out
src/ui/              brand colours and small shared components
```

`@aci/contracts` is used straight from its TypeScript source (its `react-native` field), so it does not need to be
built first.

## Building an installable APK (later)

Not set up yet. When we are ready: `npx eas build -p android --profile preview` (needs an Expo account and an
`eas.json`), then a Play Store listing under the company's developer account. Package id: `com.alumniindia.athlete`.
