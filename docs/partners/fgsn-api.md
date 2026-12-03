# Alumni Connect India × FGSN Learn — partner API

Server-to-server API for FGSN Learn to check and redeem coupons issued to Alumni Connect India athletes, and to keep
FGSN's list of members in sync. All calls come from FGSN's servers only, never from an app or browser.

- **Base URL:** `https://api.interested.alumniindia.com/api/v1/partner`
- **Format:** JSON over HTTPS (TLS 1.2+). Times are ISO 8601 in UTC.
- **Credentials:** a key id and a shared secret, handed over privately (never by email or chat in plain text). Keep the
  secret on your server only.
- **IP allow-list:** calls are accepted only from the server IPs you give us.

## Coupons

| Coupon | Looks like | Who gets it | Use |
| --- | --- | --- | --- |
| Member coupon | `FGSN-7K3MQ9XP` | every athlete with a paid membership (one per membership year) | your member discount; **one FGSN order** per coupon (can be switched to "reusable while the membership lasts" if agreed) |
| Masterclass coupon | `FGSNMC-4HT8WZ2N` | athletes whose referrals became members (3 and 5 members) | **one** free masterclass |

What we share about a member: an opaque **member reference** (`m_…`, stable, the same in every call), the coupon, its
status and its dates. We do not send names, phone numbers or emails. If you send us the phone number your customer
gave you, we only answer whether it matches the member's (`phoneMatches`); we never return it.

## Signing every request

Each request carries these headers:

| Header | Value |
| --- | --- |
| `X-ACI-Key-Id` | your key id |
| `X-ACI-Timestamp` | current time, unix seconds (must be within 5 minutes of ours) |
| `X-ACI-Nonce` | a new random string for **every** request: 16–64 characters of `A-Z a-z 0-9 _ -` |
| `X-ACI-Signature` | `v1=` + hex HMAC-SHA256 of the string below, keyed with your secret |
| `Content-Type` | `application/json` (POST only) |

String to sign (five lines joined with `\n`, no trailing newline):

```
<timestamp>
<nonce>
<METHOD in capitals>
<path including query string, e.g. /api/v1/partner/members?limit=100>
<hex SHA-256 of the exact request body bytes; for GET the hash of the empty string>
```

A nonce is accepted once; a request with a reused nonce is refused (`REPLAYED`). To retry a call, sign it again with a
new nonce and timestamp: redeem is safe to retry because it is keyed on your `orderRef`.

### Node.js example

```js
import { createHash, createHmac, randomBytes } from 'node:crypto';

const BASE = 'https://api.interested.alumniindia.com';
const KEY_ID = process.env.ACI_KEY_ID;
const SECRET = process.env.ACI_SECRET;

async function aci(method, path, body) {
  const raw = body ? JSON.stringify(body) : '';
  const ts = String(Math.floor(Date.now() / 1000));
  const nonce = randomBytes(16).toString('hex');
  const toSign = [ts, nonce, method, path, createHash('sha256').update(raw).digest('hex')].join('\n');
  const signature = 'v1=' + createHmac('sha256', SECRET).update(toSign).digest('hex');
  const res = await fetch(BASE + path, {
    method,
    headers: { 'X-ACI-Key-Id': KEY_ID, 'X-ACI-Timestamp': ts, 'X-ACI-Nonce': nonce, 'X-ACI-Signature': signature, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? raw : undefined,
  });
  return { status: res.status, data: await res.json() };
}

await aci('GET', '/api/v1/partner/ping');
await aci('POST', '/api/v1/partner/coupons/redeem', { code: 'FGSN-7K3MQ9XP', orderRef: 'FG-100045', phone: '9876543210' });
```

### PHP example

```php
function aci($method, $path, $body = null) {
    $raw = $body === null ? '' : json_encode($body);
    $ts = (string) time();
    $nonce = bin2hex(random_bytes(16));
    $toSign = implode("\n", [$ts, $nonce, $method, $path, hash('sha256', $raw)]);
    $sig = 'v1=' . hash_hmac('sha256', $toSign, getenv('ACI_SECRET'));
    $headers = ["X-ACI-Key-Id: " . getenv('ACI_KEY_ID'), "X-ACI-Timestamp: $ts", "X-ACI-Nonce: $nonce", "X-ACI-Signature: $sig", "Content-Type: application/json"];
    $ch = curl_init('https://api.interested.alumniindia.com' . $path);
    curl_setopt_array($ch, [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_HTTPHEADER => $headers, CURLOPT_RETURNTRANSFER => true]);
    if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, $raw);
    $out = curl_exec($ch);
    return [curl_getinfo($ch, CURLINFO_HTTP_CODE), json_decode($out, true)];
}
```

## Endpoints

### `GET /ping`

Checks your signing. → `{ "ok": true, "partner": "FGSN", "serverTime": "2026-12-03T10:00:00.000Z" }`

### `POST /coupons/check`

Body: `{ "code": "FGSN-7K3MQ9XP", "phone": "9876543210" }` (`phone` optional; Indian numbers with or without +91).

```json
{
  "code": "FGSN-7K3MQ9XP",
  "valid": true,
  "reason": null,
  "type": "MEMBERSHIP",
  "memberRef": "m_3f9c0a1b2c3d4e5f60718293",
  "status": "ACTIVE",
  "validFrom": "2026-12-03T09:12:00.000Z",
  "validUntil": "2027-12-03T09:12:00.000Z",
  "reusable": false,
  "redemptions": 0,
  "phoneMatches": true
}
```

`valid: false` comes with a `reason`: `NOT_FOUND`, `NOT_STARTED` (a renewal year that has not begun), `EXPIRED`,
`REFUNDED`, `NOT_ACTIVE`, `REVOKED` (masterclass coupon withdrawn), `ALREADY_REDEEMED`, `PHONE_MISMATCH`.
Masterclass coupons have `type: "MASTERCLASS"`, `status` `AVAILABLE` / `REDEEMED` / `REVOKED` and `validUntil: null`.

Checking does not use the coupon. Redeem when the order is placed.

### `POST /coupons/redeem`

Body: `{ "code": "FGSN-7K3MQ9XP", "orderRef": "FG-100045", "phone": "9876543210", "note": "optional" }`

- `orderRef` is your order or enrolment id (`A-Z a-z 0-9 . _ : / -`, up to 100). One redemption per `orderRef`; sending
  the same `code` + `orderRef` again returns the same redemption with `"replayed": true`.
- If `phone` is sent it must match the member, otherwise `PHONE_MISMATCH`.

```json
{ "redemptionId": "0b5e…", "code": "FGSN-7K3MQ9XP", "type": "MEMBERSHIP", "orderRef": "FG-100045", "memberRef": "m_3f9c…", "redeemedAt": "2026-12-03T10:01:02.000Z", "cancelledAt": null, "replayed": false }
```

Refused with HTTP 409 and `code` = one of the reasons above, or `ORDER_REF_USED` (that `orderRef` was used for another
coupon or was cancelled).

### `POST /coupons/cancel`

Body: `{ "orderRef": "FG-100045" }` — your order was cancelled or refunded. The redemption is undone; a masterclass
coupon becomes usable again. Cancelling twice is harmless (`"replayed": true`).

### `GET /members?updatedSince=<ISO time>&limit=100&cursor=<nextCursor>`

Member coupons that changed, oldest change first. Start with `updatedSince` (or nothing for everything), then pass
`nextCursor` until it is `null`. Store the last `updatedAt` you processed.

```json
{
  "items": [
    { "memberRef": "m_3f9c…", "couponCode": "FGSN-7K3MQ9XP", "status": "ACTIVE", "validFrom": "2026-12-03T09:12:00.000Z", "validUntil": "2027-12-03T09:12:00.000Z", "updatedAt": "2026-12-03T09:12:01.000Z" }
  ],
  "nextCursor": null
}
```

`status`: `ACTIVE`, `UPCOMING`, `EXPIRED`, `REFUNDED`, `CANCELLED`. `limit` up to 500.

### `GET /masterclass-coupons?updatedSince=…&limit=…&cursor=…`

Same paging. Items: `{ memberRef, couponCode, status (AVAILABLE | REDEEMED | REVOKED), unlockedAt, updatedAt }`.

## Webhooks (we call you)

When a membership is paid, refunded or runs out, or a masterclass coupon is unlocked, withdrawn or becomes usable
again, we `POST` to your webhook URL:

```json
{ "id": "6a1f…", "type": "membership.updated", "createdAt": "2026-12-03T09:12:01.000Z",
  "data": { "memberRef": "m_3f9c…", "couponCode": "FGSN-7K3MQ9XP", "status": "ACTIVE", "validFrom": "…", "validUntil": "…" } }
```

```json
{ "id": "9c2e…", "type": "masterclass_coupon.updated", "createdAt": "…",
  "data": { "memberRef": "m_3f9c…", "couponCode": "FGSNMC-4HT8WZ2N", "status": "AVAILABLE", "unlockedAt": "…" } }
```

- Signed exactly like your requests to us (same headers, same secret; the path is your webhook URL's path). Verify the
  signature and the timestamp, and refuse a nonce you have already seen.
- `X-ACI-Event-Id` (same as `id`) and `X-ACI-Event-Type` headers are included. Deliveries can repeat: de-duplicate on `id`.
- Answer with any 2xx within 10 seconds. Otherwise we retry with growing gaps (1 min … 6 h) up to 15 times.
- Webhooks can arrive out of order; the `/members` feed is the source of truth if in doubt.

## Errors

| HTTP | `code` | Meaning |
| --- | --- | --- |
| 400 | — | Body or query not valid (details in `message`) |
| 401 | `BAD_KEY`, `BAD_SIGNATURE`, `BAD_NONCE`, `BAD_TIMESTAMP`, `STALE_REQUEST`, `REPLAYED` | Signing problem |
| 403 | `IP_NOT_ALLOWED` | Call from an IP that is not on the allow-list |
| 409 | coupon reasons, `ORDER_REF_USED`, `NOT_FOUND` | Redeem/cancel refused |
| 429 | `RATE_LIMITED` | More than 600 calls a minute |
| 503 | `TRY_AGAIN` | Retry shortly (sign again with a new nonce) |

Every response has a `requestId`; quote it when reporting a problem.

## What we need from FGSN

1. Server IP addresses that will call this API.
2. Webhook URL (HTTPS).
3. Confirm: member coupon once per membership year (default), or reusable while the membership lasts?

## Operations (Alumni Connect India side)

Settings in the marketing service environment (`/opt/aai/.env`), then `up -d --no-deps marketing-service`:

| Setting | |
| --- | --- |
| `PARTNER_FGSN_KEY_ID` | e.g. `fgsn_live_` + 12 random characters; the API is off until this and the secret are set |
| `PARTNER_FGSN_SECRET` | at least 32 random characters (`openssl rand -hex 32`); type it with a hidden read, never paste it in chat |
| `PARTNER_FGSN_IPS` | FGSN server IPs, comma separated (empty = any IP, signature still required) |
| `PARTNER_FGSN_WEBHOOK_URL` | FGSN's webhook URL (empty = no webhooks) |
| `PARTNER_FGSN_MEMBER_COUPON_REUSABLE` | `true` to allow several orders per member coupon |

Redemptions are in `partner_redemptions`, webhook deliveries in `partner_webhooks` (database `aci_marketing`).
