# Google Play listing — Alumni Connect India (athlete app)

Package: `com.alumniindia.athlete` · Developer account: Alumni Connect India Private Limited (organisation)
Graphics in this folder: `play-icon-512.png`, `feature-graphic-1024x500.png`, `phone-1.png` … `phone-5.png` (1080×1920).

---

## Main store listing

**App name** (max 30): `Alumni Connect India`

**Short description** (max 80):
```
Sports scholarships at partner universities: find, check eligibility, apply.
```

**Full description** (max 4000):
```
Your sport can pay for your degree. Alumni Connect India helps athletes in India find and win sports scholarships at partner universities, and keeps everything in one place until your first day on campus and every year after.

FIND THE RIGHT SCHOLARSHIP
• Browse every open sports scholarship with its total value in rupees, seats left and closing date
• Search by sport, university or length of award
• See exactly what is covered each year (tuition, room, food, other costs) and who pays each part
• Explore partner universities: photos, facilities, sports offered and open programmes

KNOW IF YOU ARE ELIGIBLE
• Every scholarship shows "You're eligible" or the reason you are not, based on your age, gender and sport
• Save scholarships and get a reminder 7 days and 1 day before they close

APPLY FROM YOUR PHONE
• Log in with your mobile number and a one-time code by WhatsApp or SMS. No passwords
• Apply first to any open scholarship or partner university with one short form
• Add your ID documents and a coach reference straight from your camera, photos or files when needed
• Apply free. A parent or guardian gives consent for athletes under 18

FROM APPROVAL TO CAMPUS
• Track every application and university request with a clear timeline
• Read and sign your agreements in the app with a one-time code
• Pay securely and keep your receipts and GST tax invoices
• Renew your scholarship each year: register, upload proof and re-sign in a few steps

HOW IT WORKS
1. Pick a scholarship or university  2. Apply with one short form  3. Add your ID documents when a university is interested; our team verifies you and recommends you  4. Pay the admin fee and sign  5. Renew yearly

FEES, CLEARLY
Applying is free. Our admin fee (6% of the total scholarship value plus 18% GST) is payable only after a university approves your scholarship, and is refunded in full if the scholarship does not start for reasons not caused by you. See our refund policy on our website.

Alumni Connect India is run by Alumni Connect India Private Limited, Mumbai. Selection is always made by the university; no one can promise you a seat.

Questions? support@alumniindia.com · +91 86558 51749 (Mon–Sat, 10 AM–6 PM IST)
```

**App category**: Education · **Tags**: Education, Sports
**Contact email**: support@alumniindia.com · **Phone**: +91 86558 51749 · **Website**: https://interested.alumniindia.com
**Privacy policy URL**: https://interested.alumniindia.com/privacy

---

## App content (Policy → App content)

**Privacy policy**: https://interested.alumniindia.com/privacy

**App access** → "All or some functionality is restricted". Add one instruction set:
- Name: `Athlete login`
- Username / phone: `+447700900123` (a UK number from Ofcom's range reserved for fiction, so no real person owns it; set on the server as `AUTH_REVIEW_PHONE`)
- Password / code: the 6-digit review code you set with `/root/set-review-code.sh` on the server (`AUTH_REVIEW_CODE`); type it here yourself, never share it in chat
- Other information: `Tap "Log in", tap +91 to select United Kingdom (+44), enter 7700900123 (or type +447700900123), tap Send code, then enter the code above. No message is actually sent for this number; the code is fixed for reviewers.`

**Ads**: No, the app does not contain ads.

**Content rating** (IARC questionnaire): Category "Reference, News, or Educational". Answer No to violence, sexual content, language, controlled substances, gambling, and to "users can interact or exchange content" (there is no chat or user-to-user content). Expected rating: Everyone / 3+.

**Target audience and content**: age groups **16–17** and **18 and over** (applicants are school leavers and college athletes; under-18s apply with a guardian's consent). Not designed for children; no appeal to children under 13.

**News app**: No. **Government app**: No. **Health apps**: "My app does not have any health features" (a medical clearance document can be uploaded, but the app gives no health functionality). **Financial features**: "My app doesn't provide any financial features" (the admin fee is a service fee paid through our payment gateway; it is not a loan, bank, crypto or trading feature).

**Payments**: the admin fee is for a real-world service (university placement and scholarship management) and is paid through our payment gateway, which Google Play allows outside Play Billing.

### Data safety

General: Data is **encrypted in transit** (HTTPS). Users **can request deletion** → URL: https://interested.alumniindia.com/delete-account . No data is collected by third-party SDKs for ads or analytics.

| Data type | Collected | Shared | Optional? | Purposes |
|---|---|---|---|---|
| Personal info → Name | Yes | No | Required | App functionality, Account management |
| Personal info → Email address | Yes | No | Optional | App functionality, Developer communications, Account management |
| Personal info → User IDs | Yes | No | Required | App functionality, Account management |
| Personal info → Address | Yes | No | Required | App functionality |
| Personal info → Phone number | Yes | No | Required | App functionality, Developer communications, Account management |
| Personal info → Other info (date of birth, gender, guardian, academic and sports records, ID proofs) | Yes | No | Required | App functionality, Fraud prevention |
| Financial info → Purchase history (admin fee payments, invoices) | Yes | No | Required | App functionality, Account management |
| Health and fitness → Health info (injury history, medical clearance) | Yes | No | Optional | App functionality |
| Health and fitness → Fitness info (height, weight, fitness level) | Yes | No | Optional | App functionality |
| Photos and videos → Photos | Yes | No | Required | App functionality, Fraud prevention |
| Files and docs | Yes | No | Required | App functionality, Fraud prevention |

None of the data is processed ephemerally. As submitted on 2026-11-30.

Not collected: location, contacts, messages, app activity / browsing, web history, audio, calendar, device or other IDs, crash logs or diagnostics.

"Shared" is No throughout: a profile reaches a partner university only when the athlete applies to it (a user-initiated transfer, which Google exempts from "sharing"), and SMS/WhatsApp/payment providers act as our service providers. Payment card / UPI details are entered on the payment gateway's page and never reach our servers.

---

## Release

1. Play Console → **Create app**: name `Alumni Connect India`, default language English (India) – en-IN, App, Free, accept declarations.
2. Fill the **Main store listing** and **App content** sections above; upload the graphics from this folder.
3. **Testing → Internal testing → Create new release** → upload the `.aab` from the EAS build → release notes `First release` → Save → Review release → **Start rollout to Internal testing**. Add testers (email list) and share the opt-in link.
4. After testing, **Promote release → Production** (Google reviews it, usually 1–7 days for a new app).
