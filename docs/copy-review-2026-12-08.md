# Copy review: from click to registration to membership (2026-12-08)

Branch `copy/simple-conversion`, cut from `mobileapp` (f21c716). Copy and small presentation changes only: no pricing, payment or backend changes.
Not pushed, not deployed. The live site runs from `v2`, so to ship these commits they must be cherry-picked onto `v2` (leave out `apps/mobile`, as before).

## Homepage revamp: sign-up first (latest)

Goal: as many sign-ups as possible from people who open the site. The homepage now has one job, and the rest of the public site points at the same one-field sign-up.

What changed, top to bottom (phone and tablet first):

1. **The first screen is the sign-up.** Under a shorter headline sits a white card: "Register free · Takes 1 minute", `+91 [mobile number]` and **Get my scholarships**. The number is handed to the athlete portal in a 30-minute first-party cookie (never in the URL), and the portal's sign-up page sends the code at once, so the visitor lands straight on "Enter your code". One field on our site, one code, done.
2. **Not ready to sign up yet?** "See your matches in 30 seconds" plus four sport chips (Cricket, Football…) go to the /start quiz with the sport already picked.
3. **Soft gate.** On every public page except /start, /contact and the legal pages, a sign-up sheet opens after 8 seconds or half a page of scrolling. It is a bottom sheet on phones and a centred box on tablets and desktop. "Maybe later" or × closes it for the rest of the visit; it comes back on the next visit. Visitors who did the quiz see "Your N Cricket matches are waiting". It never shows to signed-in athletes.
4. **Phones and tablets: a "Register free · 1 minute" bar** at the bottom of every public page. On the homepage it appears only once the hero form has scrolled away. It opens the sign-up sheet. Scholarship pages get an **"Apply free →"** bar with the value and seats left instead, because their Apply button is far down the page.
5. **Phone header:** a red **Register free** button next to Menu (before, phones had only Menu). The menu opens with a big Register free card; Log in moved to the bottom.
6. **Shorter page.** Phone height went from about 12,800 px to about 5,300 px. Kept: open scholarships (swipeable on phones and tablets), how it works (3 steps instead of 5), "Free until a university selects you" (4 promises, plus the real fee receipt on desktop), partner universities (swipeable), 5 FAQs, and a final sign-up with the number field. Removed from the homepage: the four colour tiles, the documents checklist, the guides row and three FAQs (guides and the rest are still in the menu and footer).
7. **Other pages on phones:** smaller page titles on Scholarships, Universities, Guides and Contact. The scholarship filters now take two rows instead of four. The footer is tighter.

Checked against the local mock: the sheet opens by itself at about 8 s (phone, tablet, desktop), stays closed after "Maybe later" on reload, opens again from the bottom bar, rejects "12345", and a good number goes to the portal and shows "Enter your code" with the code already sent. Signed-in visitors get "Go to my dashboard" and no sheet or bar. Screenshots `home-v3-*` and `signup-*` are in the session notes folder.

Things to watch after release: the sheet is a pop-up, so check that Google Ads and Meta accept the landing page. It waits 8 s and closes easily, which is what both allow. In marketing, compare the share of visits that reach the portal sign-up page before and after.

Files: `apps/web-public/app/page.tsx`, `app/layout.tsx`, `app/globals.css`, `components/phone-signup.tsx` and `components/signup-sheet.tsx` (new), `components/site.tsx`, `components/mobile-nav.tsx`, `components/quiz-reminder.tsx`, `app/scholarships/page.tsx`, `app/scholarships/[slug]/page.tsx`, `app/universities/page.tsx`, `app/guides/page.tsx`, `app/contact/page.tsx`. Removed: `components/home-hero.tsx`, `components/kit-list.tsx`. Shared: `packages/web-shared/src/tracking.tsx` (saveSignupPhone). Portal: `apps/web-student/app/login/page.tsx` (sends the code for a number from any website form, not only the quiz).

The "Homepage" copy table further down describes the earlier pass; the hero form and several sections it lists are replaced by the above.

## The /start quiz (added after the copy review)

A one-question-per-screen funnel at **`/start`**, meant as the landing page for every ad and campaign link.

1. **Who is the scholarship for?** Me (boy) · Me (girl) · My son · My daughter. One tap gives the gender and whether a parent is filling it in, and the wording changes to match ("Which sport does your daughter play?").
2. **Which sport?** Icon grid with every sport (sports that are open come first).
3. **How old?** 14–25, or 26+.
4. **"Checking 45+ universities…"** for under 2 seconds.
5. **Result:**
   - With matches: "Good news: 3 scholarships match your daughter", the best tuition cover, and the university names blurred, each marked "Register to see". Button: **Show my matches**.
   - With no matches (today's live data): "Cricket scholarships for age 17 are not open yet… register free now and your answers are saved". Button: **Register free**.
   - Both ask for the mobile number on the same card ("Where should we send your matches?").
6. The number is handed to the sign-up page through a 30-minute first-party cookie (not in the URL). The sign-up page **sends the code at once** and opens on **"Last step — Enter your code"**, so the number is asked only once. The cookie is cleared as soon as it is read, so a reload does not send a second code. If sending fails, the number form shows with the number filled in and the error.
7. After the code: athletes with matches land on **Scholarships** (as promised; the apply page already asks them to finish the profile), the others on the profile form. Primary sport and gender are pre-filled there from the quiz.

Also:
- Homepage: the sport + age bar now opens `/start` with both answers, so only "who" is left. The main hero button and the final button are **Find my scholarship** (→ `/start`), and the phone sticky bar says "Find my scholarship · 30 seconds". The header **Register free** button still goes straight to sign-up for people who are ready.
- **Return-visit reminder:** anyone who did the quiz but did not register sees a small bar on every page: "Your 3 Cricket matches are waiting — Register free to see them". It can be closed for the session.
- Funnel measurement with no backend change: each quiz button has a `data-track` label (`start: who …`, `start: sport`, `start: age`, `start: phone (matches|no match)`, `home: hero check`, `reminder: open result`), so the existing click tracking records them per campaign in /marketing.
- `/start` is in the sitemap.

**To do (you):** in super-admin /marketing, point campaign links and ads at `https://interested.alumniindia.com/start` (keep the UTM tags).

Files: `apps/web-public/app/start/page.tsx`, `components/start-quiz.tsx`, `components/quiz-reminder.tsx`, `lib/eligibility.ts`, `lib/api.ts` (savedQuiz), `app/layout.tsx`, `app/page.tsx`, `components/home-hero.tsx`; shared `packages/web-shared/src/tracking.tsx` (saveQuiz/getQuizAnswers/getQuizPhone/clearQuiz) and `otp-login.tsx` (initialPhone); athlete app `app/login/page.tsx`, `components/onboarding/steps.tsx`.

Checked locally: the whole flow against live data (no matches) and against a local mock catalogue with three made-up programmes (matches), on phone and desktop. Wrong numbers are rejected. The OTP itself was not sent: no backend was running locally.

## Membership first in the athlete portal (web)

For signed-in athletes who are not members (and only when membership is on sale), membership now comes first:

- **Phones and tablets** (no side rail below 1024 px): a slim black "Become a member · ₹995/yr →" strip sits under the top bar on every portal page and stays in place while scrolling. It is hidden on /membership and on payment, agreement and receipt pages. On tablets it also says "1,000 ACI Coins + a coupon". It replaces the small "Join" button, which was hidden on phones under 400 px.
- **Phone menu:** a "Become a member · ₹995/yr" card is the first thing in the menu, above the athlete bib.
- **Home:** the membership card (with the "0 of 3 free universities used" meter) now comes before "Find your scholarship", for athletes with no award yet. Athletes with an award see it where it was.
- **Every scholarship page:** under the apply card, a "Members go first" panel says "Be at the top of {university}'s list", with the free limit and a "Become a member · ₹995/yr" link. It is not shown once the athlete has applied there.
- Desktop keeps the existing side-rail card. Prices, limits and coins come from `/marketing/membership`, as before. No payment or backend change.

- **The membership page (/membership)** now opens on the offer, not on a headline. Gone: the big "More universities. More chances." title and the long paragraph. In their place, first on phones and tablets (right column on desktop) is a price card: ₹995 / year, "about ₹83 a month · GST included", the "Free universities used 0 of 3" meter and the Become a member button. Then "What you get": the seven perks as short cards, with the first two (every university, shown first) in a heavier border. The free-vs-member table is folded into "Compare free and member". On phones and tablets a buy bar slides up at the bottom once the price card has scrolled away. Members see a small "You are a member" header and the same perks, coupon and invoices as before.
- **Rewards & coupons (/rewards)** opens with a small balance line ("0 ACI Coins") instead of a huge title. "Your coupons & prizes" comes next, so the locked FGSN Learn coupon with "Unlock with membership · ₹995/yr" is on the first screen. Then the invite card, with "Invite on WhatsApp" and "Copy invite link" right under its heading and the code on one line. The four zero-count boxes, the "Nobody yet" box and an empty coin history are hidden until there is something in them.

Files: `apps/web-student/app/(portal)/rewards/page.tsx`, `apps/web-student/app/(portal)/membership/page.tsx`, `apps/web-student/components/membership-promo.tsx` (MemberStrip, MemberEdge), `components/shell.tsx`, `app/(portal)/page.tsx`, `app/(portal)/programs/[id]/page.tsx`.

Checked against a local mock (a made-up non-member athlete) at phone 390, tablet 820 and desktop 1440: Home, scholarship page and phone menu. Screenshots `portal-*` and `membership-before-*`/`membership-after-*`, `rewards-before-*`/`rewards-after-*` are in the session notes folder. The member (already paid) view of /membership was not checked on screen. The mobile app is not changed yet.

## Problems found, biggest first

These are not copy problems, but they matter more than any wording. You decide on each one.

1. **The live site shows an empty catalogue.** On 2026-12-08 the live API returned 0 universities, 0 open scholarships, 0 seats and ₹0.
   Every visitor from an ad saw "0 Open now · 0 Seats left · ₹0 On offer", a "0 Scholarships" tile, "0 programs taking applications" in the
   ticker, and an eligibility check with **no sports to pick** (the list comes from open programmes). `/scholarships` said "No match. No scholarships
   match your search." with no next step. To a first-time visitor this looks like a dead or fake site, and it is probably the main reason for
   ~10k clicks and almost no registrations.
   *Fixed in copy:* zero counts are hidden, the eligibility check uses the platform sport list, and empty states say "being added, register free
   now" with a button. *Still needed (you decide):* publish at least a few real programmes and partner universities in the admin, so the page
   shows real scholarships. "45+ partner universities" is hard-coded while the catalogue lists none, so the claim cannot be checked.
2. **Long profile form right after sign-up.** New accounts go straight to "Athlete sign-up" (4 steps, about 50 fields, including wingspan, chest,
   waist and body fat). Before anyone sees a scholarship they can apply to, that is a lot to fill in. Options: let new athletes see scholarships
   first and ask for the profile only when they apply, and/or move body measurements to optional. *Copy change only:* the page title is now
   "Complete your profile".
3. **Membership was never mentioned before sign-up**, and the Pricing page said "There are no subscriptions" and "apply to every scholarship you
   are eligible for", which is not true now (free accounts are limited, membership is ₹995/yr). That gives a reason not to trust the paywall later.
   *Fixed:* Pricing and the FAQ now mention the optional membership. **Note:** ₹995 is written into the Pricing page. If the price changes in
   admin settings, update `apps/web-public/app/pricing/page.tsx`.
4. **Referral code field was open by default on sign-up.** An optional empty field makes people stop and look for a code. *Changed:* it is
   now behind "Have a referral code?". Links that already carry a code (`?ref=`) still open it pre-filled. Undo this if staff referrals depend on it.
5. **On phones the sign-up page gave no reason to register.** The benefits panel is hidden below desktop width, so phones (most ad traffic)
   showed only a bare form. *Fixed:* three short benefit ticks under the form on phones.
6. **No memberships yet:** at the last deploy note (2026-12-03) live payments still used the mock/test gateway, so nobody could pay for real.
   If that is still the case, nobody can become a member, whatever the copy says.
7. Not checked: where each live campaign link points (`campaign_links.destination_url`). Reading the production database was blocked in this
   session. Check this in super-admin **/marketing**: any link that points to `/scholarships` or a programme page landed on the empty state above.
   The `/scholarships` "All sports" filter is also empty while nothing is open (left as is).

## Copy changes (old → new)

Examples use the default limits (2 universities, 3 open applications), ₹995 and 1,000 coins. On screen, those numbers come from the live settings.

### Homepage (`apps/web-public/app/page.tsx`, `components/home-hero.tsx`, `site.tsx`, `mobile-nav.tsx`, `kit-list.tsx`)

| Where | Old | New |
|---|---|---|
| Hero subheadline | Alumni Connect India is partnered with 45+ universities across India. Create your free profile and check your eligibility in a minute. | We help school and college athletes win sports scholarships at 45+ universities across India. Pick your sport and age to see what you can get. Registering is free and takes 1 minute. |
| Eligibility button | Check eligibility | See my scholarships |
| Eligibility result (match) | You are eligible for N scholarships · button "Create free profile" | Good news: N scholarships match you · button "Register free to apply" |
| Eligibility result (none) | Nothing open for X at Y right now. New scholarships open through the year. Create your profile and we will match you first. | No X scholarship open for age Y today. New scholarships open through the year. Register free now so you can apply the day one opens. · "Register free" |
| Hero stats when nothing is open | 45+ / 0 Open now / 0 Seats left / ₹0 On offer | 45+ Partner universities / 100% Top scholarship / ₹0 To register and apply / 1 min To register (live counts come back when programmes are open) |
| Main CTA (hero, header, phone menu, final block, footer, kit list) | Create free profile / Create profile / Create your profile | Register free |
| Secondary CTA | Browse scholarships | See all scholarships |
| Hero trust line | Free to apply · Pay only after approval · Verified universities | Free to register and apply · Pay only if a university selects you · No passwords |
| Ticker | Free profile & eligibility check … 0 programs taking applications, 0 seats left … Scholarships renewed every year | Free to register and apply … (counts only when > 0) … Pay only if you are selected |
| Tiles | 0 Scholarships open now · Create profile / Mobile + one-time code · Free to apply / Pay only after approval | Scholarships / See what is open · Register free / Mobile number + code · 1 min · Free to apply / Pay only if you are selected |
| Open-now empty state | New scholarships are being added. Create your profile now so you are ready to apply the day they open. | New scholarships are being added. Be first in line. Register free today and finish your profile, so you can apply the day they open. |
| How it works title | From your phone to campus in five steps / Everything happens online. The portal always tells you what comes next. | Five simple steps, all on your phone / No office visits. The athlete portal tells you what to do next. |
| Steps | Build your profile · Apply · Get approved · Pay & sign · Renew yearly (long texts) | Register free · Apply free · Get selected · Pay & sign ("Only if you are selected…") · Renew each year (each one or two short sentences) |
| Promise section | Six rules we play by (university has final say first; "Every signature has a trail") | Why athletes and parents trust us: No fee unless you are selected · You see the money first · The university decides (+ "be careful of anyone who promises a seat") · No passwords to forget · Your documents are safe · Everything in writing |
| Documents section | Before you start / Keep these documents ready / Your profile takes about 15 minutes… | After you register / Documents you will need later / You do not need these to register. Register first, then upload them from your phone… |
| Kit list footer | You can sign up now — documents are uploaded in the last step. | Register now — you upload documents later. |
| Universities title | 45+ universities, one profile | One free profile. 45+ universities. |
| Guides title | Know the game off the field | Free guides for athletes and parents |
| FAQ | starts with "Who decides…"; fee answer long | New first two: **Is it free?** (free to register and apply, admin fee only if selected, optional membership) and **How long does it take to register?** (about a minute); other answers shortened |
| Final block | 15 minutes to start · One free athlete profile, 45+ partner universities. Log in with a WhatsApp or SMS code — no passwords. · Check eligibility | 1 minute to register · One free profile reaches 45+ partner universities. Register with your mobile number. No fees to apply, no passwords. · See my scholarships |
| Phone sticky bar | Create your free athlete profile / Up to 100% scholarship · 45+ universities | Register free in 1 minute / Up to 100% scholarship · 45+ universities · Free to apply |

### Scholarships and Pricing pages

| Where | Old | New |
|---|---|---|
| /scholarships title + intro | Athletic scholarships / All values are in Indian Rupees… our admin fee is payable only if you are awarded. | Sports scholarships / Each scholarship shows what it pays every year, in rupees. Applying is free. You pay the admin fee only if a university selects you. |
| /scholarships empty (no filters) | No match / No scholarships match your search. | Opening soon / New scholarships are being added. Register free today so you can apply the day they open. · **Register free** button |
| /pricing intro | There are no subscriptions and no hidden charges. You pay only if a university approves a scholarship for you. | Registering and applying are free. You pay the admin fee only if a university approves a scholarship for you. There are no hidden charges. |
| /pricing applications | free — apply to every scholarship you are eligible for. | free. A free account can apply to a limited number of universities at a time. |
| /pricing (new line) | — | Athlete membership (optional): ₹995 a year, GST included. Members apply to as many universities as they like and are shown first. You do not need it to apply or to receive a scholarship. |

### Sign-up (`apps/web-student/app/login/page.tsx`, `(portal)/onboarding/page.tsx`)

| Where | Old | New |
|---|---|---|
| Eyebrow | New athlete | Free · takes 1 minute |
| Title | Create your athlete account | Register free |
| Subtitle | Start with your mobile number. We will verify it with a one-time code. | Enter your mobile number. We will send you a 6-digit code on WhatsApp or SMS. |
| Login subtitle | …we will create your account. | …we will create your free account. |
| Side panel points | Log in with a code… / Apply, pay and sign agreements online / Renewal reminders every year on WhatsApp | See scholarships that match your sport and age / Apply free — pay only if a university selects you / Log in with a code on WhatsApp or SMS — no passwords (also shown under the form on phones) |
| Referral field | open on the sign-up page | behind "Have a referral code?" unless a code came with the link |
| Onboarding title | Athlete sign-up | Complete your profile |

### Membership pitch and free-limit banner (web `components/membership-promo.tsx`, `(portal)/membership/page.tsx`; app `src/membership/*`, `app/login.tsx`)

| Where | Old | New |
|---|---|---|
| Headline (portal home, membership page, app) | Get seen first. Apply everywhere. | More universities. More chances. |
| Lapsed headline | Come back to the front of the queue. | Get back to the top of the list. |
| Pitch text | Members are shown first to universities, apply to as many as they like, and get 1,000 ACI Coins plus an FGSN Learn coupon. | Free accounts can apply to 2 universities and 3 open applications. Members apply to as many universities as they like, are shown first, and get 1,000 ACI Coins plus an FGSN Learn coupon. |
| Membership page intro | One year for ₹995, GST included (about ₹83 a month). Free accounts stop at …; members apply everywhere… | Free accounts can apply to …. Members apply to as many universities as they like and are shown first. One year costs ₹995 with GST — about ₹83 a month — and you also get… |
| Benefit 1 / 2 | Unlimited universities: Free accounts stop at …. Members apply everywhere. / Shown first: Your applications sit at the top when coaches and universities review athletes. | Apply to more universities: Free accounts can apply to …. Members have no limit. / Shown first to universities: When a university looks at athletes, your application is at the top of the list. |
| Buy button | Pay and become a member | Become a member · ₹995 (price from settings) |
| Profile side card | Make this profile go further · Unlimited universities (free: …) | Get more chances · No university limit (free: …) |
| Free-limit banner (not full) | Members apply to every university and are shown first. | Free accounts can apply to 2 universities and 3 open applications. Members have no limit and are shown first. |
| Free-limit banner (full) | You cannot apply to more universities on a free account. | You have used your free applications. Become a member to apply to more universities and be shown first. |
| App login | No password needed / Log in or sign up / Enter your mobile number. We send you a one-time code. | Free · takes 1 minute / Register free or log in / Enter your mobile number. We send you a 6-digit code on WhatsApp or SMS. No password needed. |

## Checked

- `tsc --noEmit` passes for web-public, web-student and mobile.
- web-public was run locally against the live public catalogue (tracking opted out). Before and after screenshots of the homepage and sign-up page
  (desktop 1440 px and phone 390 px), plus after shots of /scholarships and /pricing, are in the session notes folder, not in the repo.
- The eligibility check was tested with the empty live catalogue: Cricket, age 17 → "No Cricket scholarship open for age 17 today" + Register free.
- The portal membership placements were checked on screen against a local mock (see above). Not checked: the real backend, and the mobile app on a device.
