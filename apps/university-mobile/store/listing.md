# ACI University: store listings and form answers

Package and bundle `com.alumniindia.university` · Google Play app 4974349027184558117 · App Store Connect app 6850426386.
Prepared 2026-12-23. **Nothing here has been entered or submitted yet.**

Pictures in this folder (all people and the university in them are invented):
- Google Play: `play-icon-512.png`, `feature-graphic-1024x500.png`, `phone-1.png` to `phone-5.png` (1080×1920)
- App Store: `iphone-6.9-1.png` to `iphone-6.9-5.png` (1320×2868). No iPad pictures: the app is for iPhone only.

To make them again: `scripts/seed-store-sample.mjs`, then `apps/staff-mobile/scripts/store-capture.mjs`, then `store-images.cjs`.

## Texts for both stores

**Name** (max 30): `ACI University`

**Play short description** (max 80) / **App Store promotional text**:
```
For partner universities: review athletes, offer scholarships, follow students.
```

**App Store subtitle** (max 30): `For our partner universities`

**App Store keywords** (max 100):
```
university,scholarship,sports,athlete,admissions,registrar,application,college,students,India
```

**Full description**:
```
ACI University is for universities that work with Alumni Connect India. Your team can look after sports scholarships from a phone: decide on applications, offer scholarships and follow the students who receive them.

You need a university login. Alumni Connect India sets up the first one, and the head of your university's logins can add colleagues.

APPLICATIONS
• See which athletes are waiting for your decision
• Open an athlete's profile, sports record and documents
• Approve with your letter, or reject with a reason

ATHLETE REQUESTS
• See athletes who would like to join your university
• Say whether you are interested

SCHOLARSHIPS
• Create a scholarship: value, seats, courses and who can apply
• Send it for approval. Alumni Connect India checks it before athletes see it

STUDENTS
• See everybody who has a scholarship from you
• Open signed scholarship agreements
• Follow yearly renewals

YOUR UNIVERSITY
• Edit the page that athletes and parents see
• Decide what each colleague may do

SECURITY
• Sign in with a one-time code. There are no passwords
• The app locks with your fingerprint, face or phone code
• Sign out a lost phone from another one

Are you an athlete? Please use the Alumni Connect India app for athletes instead.

Help: support@alumniindia.com
```

**Category**: Google Play *Education*; App Store *Education*, second *Business*
**Website**: https://interested.alumniindia.com · **Support**: https://interested.alumniindia.com/contact
**Privacy policy**: https://interested.alumniindia.com/privacy
**Copyright**: `2026 Alumni Connect India Private Limited`
**Price**: free. **Countries**: India.

## Login for the reviewers

Both stores: sign-in required.
- Phone: `+447700900456` (from a range reserved for fiction, so nobody owns it)
- Code: the 6-digit `AUTH_REVIEW_UNIVERSITY_CODE` on the server. **Type it into the console yourself. Never write it here: this repository is public.**

Notes for the reviewer:
```
This app is for staff of universities that have a partnership with Alumni Connect India. There is no public sign-up: accounts are made by us or by the head of a university's logins.

Sign in: keep "WhatsApp" selected, type +447700900456 with the plus sign, tap Send code, then type the code given above. No message is sent to this number; the code is fixed for review.

The account belongs to a sample university. All athletes in it are invented, and it has no students yet. You can approve or reject the waiting applications.

There are no payments in the app. To close an account: Account > Help, or close my account.
```

## Google Play: App content

| Form | Answer |
|---|---|
| App access | Restricted: use the login above |
| Ads | No |
| Content rating | Reference, News or Educational. No to every question about violence, sex, language, drugs and gambling. Users cannot chat with each other or share content publicly without our check |
| Target audience | 18 and over only |
| News, government, health, financial features | No to all |
| Account creation | The app does not let people create an account themselves. If asked for a deletion link: https://interested.alumniindia.com/delete-account |

**Data safety**: encrypted in transit: yes. People can ask for deletion: yes. Nothing is shared or used for ads.

| Data | Required? | Why |
|---|---|---|
| Name | Required | App functionality, account management |
| Phone number | Required | App functionality, account management |
| Email address | Optional | App functionality, account management |
| User IDs | Required | App functionality, account management |
| Photos (public page, photographed letters) | Optional | App functionality |
| Files and documents (decision letters) | Optional | App functionality |
| Device or other IDs (token for notifications, name of the phone) | Optional | App functionality, security |

Not collected: location, contacts, messages, audio, health, payments, browsing, crash logs.

## App Store: App Privacy

Linked to the person, not used for tracking, purpose *App Functionality*: name, email address, phone number, photos, other user content (letters), user ID, device ID.
**Age rating**: None or No to everything. **Encryption**: only standard HTTPS (`usesNonExemptEncryption` is false). **Content rights**: no third-party content.

## Before submitting

1. Reviewer code: `/root/set-university-review-code.sh` on the server asks for it (hidden).
2. Put the sample university live: deploy `SAMPLE_UNIVERSITY_ID` support (application and university services), then load `scripts/store-sample.sql`. It adds one hidden university, two scholarships, three applications and one athlete request, all invented. Load it again before every review to reset it; `-v remove=1` takes it out. `scripts/e2e-store-sample.mjs` tests it on a local server.
3. Build version 1.0.0 again: the builds already in the stores still have the old seat and agreement screens.
4. Try that build on a real Android phone and a real iPhone against the live server.
5. Fill in the forms, then submit.

**What Apple may ask**: the app is only for organisations we work with. Apple sometimes refuses such apps for the public store (guideline 3.2) and suggests *unlisted* distribution, which means a link instead of search. That would also suit us. The seller name shown is that of the Apple account holder, because the account is an individual one.
