# Hand-over: more sign-ups and memberships (2026-12-08)

Read this first if you are picking this work up on another computer or in a new Claude session.
The detailed old → new copy tables are in [`docs/copy-review-2026-12-08.md`](../../copy-review-2026-12-08.md).

## Why this work happened

The website gets about 10,000 clicks and opens, but almost nobody registers and nobody has bought a membership.
The ask was: plain, action-led words; a flow that pulls visitors into registering; membership first once logged in;
and a homepage rebuilt around sign-ups, good on phones and tablets. Not changed: prices, payment logic, backend
behaviour. The 6% fee is always called the "admin fee".

## Branches (all pushed to origin)

| Branch | What it is | Status |
| --- | --- | --- |
| `copy/simple-conversion` | Where the work was done, cut from `mobileapp` (f21c716). Includes the mobile-app copy commit. | Pushed. Not merged anywhere. |
| `release/v2-conversion` | The same web work on top of `origin/v2` (1c38d0c), ready to release. No `apps/mobile`. | Pushed. **Not merged into `v2`, not deployed.** |

To release: fast-forward `v2` to `release/v2-conversion` (it sits directly on top of `origin/v2`), push `v2`, then deploy
as usual (rebuild **web-public** and **web-student**; no backend service, no migration, no `.env` change).
Then merge `v2` into `mobileapp` as usual. The mobile-app copy commit (`867c060`, `apps/mobile` only) is on
`copy/simple-conversion`; cherry-pick it onto `mobileapp` when the app is next worked on.

## What changed, in the order it was built

### 1. Plain copy (web and app)
Homepage, sign-up, membership pitch, free-limit banners, pricing and scholarships pages. Buttons say what happens:
"Register free", "Find my scholarship", "Become a member · ₹995". The pricing page no longer says "no subscriptions"
(it now mentions the optional ₹995 membership — that price is typed into the page, see open items).

### 2. `/start` — a 30-second quiz (web-public)
Who is it for → sport → age → "checking" → result. With matches: "Good news: N scholarships match…" with the
university names blurred and "Register to see". Then a mobile-number field. Sport and age chips on the homepage
link straight into it (`/start?sport=Cricket`). Answers are saved in a 30-day cookie `aci_quiz`; the
"Your N matches are waiting" bar (`components/quiz-reminder.tsx`) follows the visitor around the site until they register.

### 3. The number is asked only once
Any number typed on the public site (quiz, homepage form, sign-up sheet) is saved in a **30-minute first-party cookie
`aci_quiz_phone`** (never in the URL) and the visitor goes to `athlete…/login?signup=1&from=…`. The sign-up page reads
it, clears it at once, and `OtpLogin` (`initialPhone` + `autoSend`) **sends the code immediately**, so the visitor lands
on "Enter your code". New athletes then go to `/programs` (quiz with matches) or `/onboarding`.
Code: `packages/web-shared/src/tracking.tsx` (`saveQuiz`, `saveSignupPhone`, `getQuizPhone`, `clearQuiz`),
`packages/web-shared/src/otp-login.tsx`, `apps/web-student/app/login/page.tsx`.

### 4. Membership first in the athlete portal (web-student)
For non-members while membership is on sale:
- Home: the membership card comes before "Find your scholarship".
- Scholarship pages: a "Members go first — be at the top of {university}'s list" panel (`MemberEdge`).
- `/membership`: opens with the price card (₹995 / year, about ₹83 a month, free-limit meter, buy button), then short
  perk cards; the free-vs-member table is folded away; on narrow screens a buy bar slides up once the price card is gone.
- `/rewards`: small balance line, coupons first (FGSN coupon → "Unlock with membership"), invite card with WhatsApp and
  copy-link up top; empty boxes hidden.
- On `copy/simple-conversion` only: a member strip under the phone/tablet top bar and a membership card first in the
  phone menu. **Not in the release branch**: on v2 phones and tablets show the app's own screens (see below), so these
  would never be visible; v2 has its own pay-to-join bar instead.

### 5. Homepage rebuilt: sign-up first (web-public)
- **First screen = sign-up**: "Register free · Takes 1 minute", `+91 [number]`, **Get my scholarships**; under it
  "Not ready yet? See your matches in 30 seconds" + 4 sport chips into the quiz.
- **Soft gate** (`components/signup-sheet.tsx`, mounted in `app/layout.tsx`): a sign-up sheet opens after **8 s or
  50 % scroll** on every public page except `/start`, `/contact` and the legal pages. Bottom sheet on phones, centred box
  from tablet up. "Maybe later"/×/Esc closes it for the rest of the visit (`sessionStorage aci_signup_sheet`); it comes
  back on the next visit. Quiz-takers see "Your N {sport} matches are waiting". Never shown to signed-in athletes
  (cookie `aci_signed_in=athlete`). Buttons with `SignupButton` open it on demand.
- **Phones and tablets**: "Register free · 1 minute" bar on every public page (on the homepage only once the hero form
  has scrolled away); scholarship pages get an "Apply free →" bar with value and seats instead. Phone header has a red
  **Register free** button next to Menu; the menu opens with a Register card.
- Page shortened from 10 sections to 6 (phone height ~12,800 → ~5,300 px): open scholarships and partner universities
  are swipeable rows on phones/tablets; 3 steps; 4 promises (+ the fee receipt on desktop); 5 FAQs; final sign-up box.
  Removed from the homepage: colour tiles, documents checklist, guides row (guides stay in the menu and footer).
  `components/home-hero.tsx` and `components/kit-list.tsx` were deleted (unused).
- Other public pages on phones: smaller titles, scholarship filters in 2 rows instead of 4, tighter footer.
- One shared form: `components/phone-signup.tsx` (validates `^[6-9]\d{9}$`, click tracking `data-track="<source>: register"`).

## Release-branch notes (how it differs from `copy/simple-conversion`)

`origin/v2` gained commits from the other PC on 2026-12-07 that this branch did not have:
`661921f` (portal shows the **athlete app's React Native screens on phones and tablets** through react-native-web;
`apps/web-student/native` is generated by `scripts/sync-native.mjs` — never edit it by hand),
`1c38d0c` (Member tab, pay-to-join bar), `ab6965f` (default homepage banner `public/hero-campus.jpg`),
`b8102ef` (email login codes for staff/university), plus employee-referral pages. Resolved as follows:
- `apps/web-student/components/shell.tsx`: kept v2's version (no member strip / menu card, see 4).
- `packages/web-shared/src/otp-login.tsx`: both — v2's email login and this work's `initialPhone`/`autoSend`.
- `apps/web-student/app/login/page.tsx`: on phones/tablets v2 shows the app's login screen, which cannot see a number
  typed on the website. Added (commit "a number typed on the website skips the app login on phones"): when a number
  came from the public site, the portal's own form is shown instead and sends the code at once; the app screens take
  over after the code.
- `apps/web-public/app/page.tsx`: the new homepage, with v2's banner-photo fallback re-applied.

## How it was checked

- `tsc --noEmit` for web-public and web-student on both branches; `next build` of both apps on the release branch.
- Locally against a mock API with made-up programmes (`mock-api.mjs` in this folder: "Demo University A/B/C", a
  made-up non-member athlete; cookie `mock_anon=1` makes the browser a new visitor) at 390 / 820 / 1440 px:
  quiz with and without matches, the sheet opening at ~8 s, staying closed after "Maybe later", reopening from the bar,
  "12345" rejected, a good number landing on "Enter your code" with the code already requested.
- **Not checked**: the real backend and real OTP delivery; the release branch's phone/tablet login with the app screens
  in a browser (typecheck and build only); the paid-member views of `/membership` and `/rewards`; the mobile app on a device.

Run locally: `node docs/handover/2026-12-08-conversion/mock-api.mjs` (port 8799), then each web app with
`API_GATEWAY_URL=http://127.0.0.1:8799` (`next dev -p 3011` for web-public with
`NEXT_PUBLIC_STUDENT_APP_URL=http://localhost:3012`, `next dev -p 3012` for web-student with
`NEXT_PUBLIC_PUBLIC_SITE_URL=http://localhost:3011`). Delete `.next` after changing `NEXT_PUBLIC_*` values.

Screenshots in this folder: `home-v3-before-phone.png` / `home-v3-after-*.png`, `signup-sheet-*.png`,
`signup-code-phone.png`, `quiz-mock-5-result-phone.png`, `membership-after-phone.png`, `rewards-after-phone.png`.

## Problems that are not about copy (still open)

1. **The live catalogue was empty** (0 open programmes on 2026-12-08). The site handles it ("Coming soon", quiz says
   "not open yet"), but nothing converts like real scholarships. Publish programmes in admin.
2. **Payments still use the mock gateway**, so nobody can really buy a membership. Activate the real gateway.
3. **Onboarding asks ~50 fields right after sign-up.** Consider asking for them only when the athlete applies.
4. **₹995 is typed into the pricing page** (`apps/web-public/app/pricing/page.tsx`); change it there if the price changes.
5. **Campaign links**: point ads and campaign links at `https://interested.alumniindia.com/start` or the homepage
   (super-admin → Marketing), keeping the UTM tags.
6. **Ads policy**: the sign-up sheet is a pop-up. It waits 8 s and closes easily, which Google Ads and Meta allow, but
   check the landing page is accepted after release. In Marketing, compare visits → sign-up page before and after.
7. The mobile app itself is unchanged apart from copy (user: "will do mobile app later").
