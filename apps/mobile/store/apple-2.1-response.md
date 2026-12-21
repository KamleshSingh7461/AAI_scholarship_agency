# Reply to App Review – Guideline 2.1 (Information Needed)

**Before resubmitting: remove the five demo universities** (Amity, Galgotias, CU, RNTU, SAGE). Section 6 says logos are shown with the partner's permission, which is only true for LPU, and Apple can reject apps showing other institutions' marks without permission.

Paste the block below into **App Review Information → Notes** (version 1.0, build 11), upload the new iPhone screenshots across **View All Sizes in Media Manager**, then **Resubmit to App Review**.

---

SIGN-IN FOR REVIEW
Login is by mobile number and one-time code (no password). Tap the profile icon (top right) or use the Home card, tap +91 to select United Kingdom (+44), type 7700900123 (WhatsApp is auto-selected for non-India numbers), tap Send code, then enter the 6-digit review code from the Password field. No WhatsApp message or SMS is sent to this review number; the code is fixed for review.

1. SCREEN RECORDING
Attached (recorded on a physical iPhone, latest iOS, on an earlier 1.0 test build). Build 11 keeps the same core browse, OTP login, athlete profile, application, and account-deletion flows, and adds the country-code selector on login and direct university applications.

2. PURPOSE AND AUDIENCE
Alumni Connect India helps student-athletes in India (school leavers and college athletes, 16+) find and apply for sports scholarships at partner universities. It solves a real gap: sports scholarships are scattered, unclear about what they cover, and hard to apply for. The app lists open scholarships with their real value, seats and deadline, checks eligibility (age, gender, sport), lets athletes apply with one short form, upload documents, and track each application through review, university decision, agreement signing and yearly renewal.

3. HOW TO USE THE MAIN FEATURES
- Browse without logging in: Home, Scholarships (search, filter by sport), Universities, scholarship details and university pages.
- Log in with the review account above (no WhatsApp/SMS needed).
- Apply first: tap any open scholarship or partner university ("Apply here") to apply with one short form, then add ID documents and a coach reference when requested.
- Athlete profile: profile photo (top right) shows the short form and full 4-step profile (personal, academic, sports, documents and references).
- Member tab: optional annual membership for athletes who want priority university visibility and unlimited applications.
- My scholarship tab: applications, university requests, agreements, payments and renewals for the logged-in athlete.
- Account deletion: profile photo (top right) > Account > Request account deletion (also on the Contact screen). Completed within 30 days (https://interested.alumniindia.com/delete-account).
No sample files are needed; documents can be uploaded from the camera or photos.

4. EXTERNAL SERVICES
- Our own backend and database (hosted on a private server in India) for accounts, scholarships and applications.
- One-time codes: WhatsApp Business (Meta) and SMS (MSG91).
- Email notifications: our SMTP mail server.
- Payments: an Indian payment gateway for real-world services (optional scholarship membership and post-approval scholarship placement/management admin fee, charged only after a university approves an athlete), so in-app purchase does not apply (guideline 3.1.3(e)). The review account has no award, so no post-approval fee appears.
- Expo (app build and delivery). No AI services, ads or tracking.

5. REGIONAL DIFFERENCES
The app works the same in every region. Scholarships are at universities in India and amounts are shown in Indian rupees.

6. REGULATION AND THIRD-PARTY MATERIAL
Alumni Connect India Private Limited (CIN U93190MH2025PTC449922, GSTIN 27ABDCA0682P1ZA) works with partner universities, which make all selection decisions; we do not guarantee admission or scholarships. University names, logos and photos are shown with partner permission or standard public listing data. The app is not a bank, lender or regulated financial service.

---

## Screen recording checklist (iPhone, build 5 from TestFlight)

Use Control Centre → Screen Recording. Keep it about 1–2 minutes, no editing needed.

1. Start recording with the app **closed**, then tap the app icon to launch it.
2. Swipe through the 3 welcome slides → **Explore scholarships first**.
3. On Home, scroll a little; tap a sport tile; open a scholarship; scroll its details.
4. Open **Universities** → tap the university → scroll.
5. Tap the **profile icon** (top right) → tap `+91` to pick `United Kingdom (+44)`, type `7700900123`, **Send code**, type the review code.
6. Open **My scholarship** (bottom tab), then the **profile photo** (top right) → scroll to **Account** → tap **Request account deletion** → the confirmation message appears (this sends a request for the review account to our team; that's fine, just ignore it).
7. Stop recording. In App Store Connect → version 1.0 → **App Review Information → Attachment**, upload the video (or add a private link to it in the Notes).
