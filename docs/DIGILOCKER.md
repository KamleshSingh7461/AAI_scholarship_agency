# Aadhaar verification through DigiLocker, and short registration

Built on the official "Requester - Meri Pehchaan API Specification" v2.4 (Sep 2026, published on API Setu).

## What the athlete sees

1. Open the profile. A bar says how far they are from applying ("Only 35% away from applying").
2. **Verify with Aadhaar (DigiLocker)**: sign in on DigiLocker, agree, come back. Name, date of birth, gender and
   address are filled in, the account is marked **Aadhaar verified**, and the ID, date-of-birth and address documents
   are no longer asked for.
3. One short form asks only for what is still missing: photo, email, sport, school, one reference, and a
   parent or guardian if under 18. The longer details (medals, measurements, marksheets) stay available and optional.
4. Submit, then apply.

Athletes without an Indian Aadhaar, or who prefer not to use it, use the same form and upload the three documents.

## Rules

| Rule | How it is enforced |
|---|---|
| No Aadhaar number is stored, full or partial | The XML is read in memory; only name, date of birth, gender and address are taken |
| No Aadhaar document or photo is stored | The file is never written to disk, database, file storage or logs |
| DigiLocker tokens are not stored | Used for one request, then revoked |
| Only real Aadhaar data counts | Values come from the e-Aadhaar XML with its HMAC checked, never from the self-declared DigiLocker name |
| One Aadhaar, one athlete account | Two keyed hashes, each with a unique database constraint: the DigiLocker id, and the person (name, date of birth, gender, last four digits), so a second DigiLocker account does not help. The digits are used only inside the hash. If DigiLocker sends no digits, only the first hash applies |
| A year of birth is not a date of birth | If the Aadhaar shows only the year, the athlete enters the full date inside that year and uploads a date of birth proof. If they could be under 18, a parent must agree |
| The sign-in cannot be attached to another account | One-time `state` bound to the signed-in athlete, 10 minutes, PKCE, and a fresh DigiLocker login every time |
| Under 18 needs a parent | Parent or guardian consent is recorded; a minor verified without it is refused and nothing is saved |
| Existing data is kept | Verification only fills empty fields. Anything that differs goes to review, nothing is overwritten |
| Verified details cannot be edited afterwards | Name, date of birth and gender are locked to the verified values on the server |
| A small typing mistake is easy to fix | If only the name or only the date of birth differs, the athlete can accept the Aadhaar value; the old value stays in the audit log |
| If both differ, staff decide | Approve, reject or reset on the athlete's page in the staff portal, each audited |
| Staff rejection brings the documents back | The three documents are required again, and a submitted profile is reopened for the athlete |

"Aadhaar verified" proves identity only. Aadhaar is not proof of citizenship, so nationality is still the athlete's answer.

## Existing athletes

The migration only adds a table. No profile, document, application or status changes. Submitted and verified athletes
stay as they are and may verify if they wish. Partly filled profiles keep every value and see only what is missing.

## Switching it on

Until the first three values are set the button is hidden and registration works with uploads.

```
DIGILOCKER_CLIENT_ID=
DIGILOCKER_CLIENT_SECRET=
IDENTITY_HASH_SECRET=            # 32+ random characters. Never change it: it is what stops one Aadhaar being used twice
DIGILOCKER_REDIRECT_URI=         # default: <STUDENT_WEB_URL>/identity/return
DIGILOCKER_PURPOSE=Athlete identity verification
DIGILOCKER_SERVICE_NAME=Sports Scholarship Registration
```

Register this exact address as the redirect URI in the API Setu / DigiLocker partner portal:

`https://athlete.interested.alumniindia.com/identity/return`

Put the secret straight into the server's `.env`. Never commit it or paste it into a chat.

Try one real Aadhaar before announcing it: the spec does not print a sample e-Aadhaar XML, so the parser follows the
standard UIDAI layout (`UidData` with `Poi` and `Poa`) and has only been run against a local stand-in.

## Local testing

`node scripts/mock-digilocker.mjs` runs a stand-in DigiLocker on port 4999 with made-up people. In `.env` set
`DIGILOCKER_BASE_URL=http://localhost:4999`, `DIGILOCKER_CLIENT_ID=local-test` and
`DIGILOCKER_CLIENT_SECRET=local-test-secret`. A non-government address is refused when `APP_ENV=production`.

- `npm test -w @aci/athlete-service`: the name, date and address rules (also in CI).
- `node scripts/e2e-identity.mjs`: the whole flow and every loophole in the table above, against running services.
  It clears the Aadhaar checks in the local database first.

## Not covered yet

The Android and iPhone apps show the progress bar and the short form once updated, but the DigiLocker button is on the
website only. Verifying on the website counts in the app straight away.
