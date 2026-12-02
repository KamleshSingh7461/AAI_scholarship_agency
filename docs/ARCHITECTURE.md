# Architecture

## Principles

- **Database per service.** Each service owns its PostgreSQL database and its own DB user; no service reads another's
  tables. Cross-service data is obtained by a synchronous internal call (only when an answer is needed *now*) or by
  consuming events and keeping a local projection (e.g. finance keeps `award_ledgers`).
- **Reliable events.** State changes and their events are written in the same DB transaction (transactional
  **outbox**); a relay publishes to RabbitMQ with publisher confirms. Consumers record each processed event id in
  `processed_events` inside the same transaction as their own writes (**inbox**), so redelivery is harmless.
  Failed messages retry with a delay queue and land in `<service>.events.dead` after 6 attempts.
- **Zero-trust auth.** The gateway routes; every service verifies the RS256 access token itself. Service-to-service
  endpoints live under `/internal/*`, require `x-internal-token`, and are blocked by the gateway.
- **Money is integers.** Minor units (paise/cents) everywhere, percentages in basis points, FX as rate×10000. Each
  award snapshots the USD↔INR rate at grant so history never restates.
- **Idempotency everywhere it matters.** Payment orders are reused per reference; webhook events are de-duplicated by
  provider event id; journal entries have unique idempotency keys; seat counters change via single conditional
  `UPDATE`s; application transitions use optimistic concurrency.

## Services and ports

| Service | Port | Owns |
| --- | --- | --- |
| api-gateway | 8080 | nothing (stateless; Redis for rate limits) |
| auth | 4001 | users, OTP challenges, sessions |
| athlete | 4002 | athlete profiles, academics, sports metrics, document links, references |
| university | 4003 | universities, MoUs, allocations, programs, seat reservations |
| application | 4004 | applications, status history, notes, awards, award years |
| payment | 4005 | payment orders, webhook log, refunds |
| esign | 4006 | agreement templates (versioned), envelopes, signing event log |
| document | 4007 | document metadata (bytes in S3) |
| notification | 4008 | templates, delivery log/queue |
| finance | 4009 | FX rates, award ledger projection, journal, expense schedule, disbursements, report runs |
| marketing | 4010 | website campaign links, link clicks, anonymous visitors, touches, page views/clicks, visitor↔athlete links, attributed conversions |

## Event catalogue (topic exchange `aci.events`)

| Event | Producer | Consumers |
| --- | --- | --- |
| `auth.user.registered` | auth | notification (welcome), marketing (signup conversion) |
| `athlete.profile.submitted` / `.reviewed` | athlete | notification, marketing (profile-completed conversion) |
| `application.submitted` / `.status_changed` | application | notification, marketing (application conversion) |
| `payment.succeeded` / `.failed` / `.refunded` | payment | application (submit), finance (fee income), notification, marketing (admin-fee conversion) |
| `award.offered` | application | notification (sign agreements) |
| `esign.envelope.signed` / `.declined` / `.viewed` / `.expired` | esign | application (activate / renew) |
| `award.activated` | application | finance (book revenue, schedule, commission), notification |
| `award.renewal_due` / `.renewal_opened` / `.renewed` | application | notification, finance (recognise year) |
| `award.suspended` / `.reinstated` / `.revoked` / `.completed` / `.expired` | application | finance, notification |
| `award.university_confirmed` | application | finance (audit view) |
| `notification.requested` | any | notification |

## Synchronous internal calls

- application → athlete `GET /internal/athletes/by-user/:id` (eligibility snapshot)
- application → university `GET /internal/programs/:id`, `POST /internal/seats/{reserve,confirm,release,return}`
- application → payment `POST /internal/orders`, `POST /internal/orders/:id/refund`
- application → esign `POST /internal/envelopes`, `POST /internal/envelopes/:id/void`
- auth → notification `POST /internal/otp`
- athlete → document `POST /internal/documents/validate`
- esign/finance → document `POST /internal/documents` (store generated PDFs/reports)
- university → finance `GET /internal/fx/latest`

## Security model

- Login: phone + 6-digit OTP (WhatsApp default, SMS fallback). Codes are HMAC-hashed with a pepper, expire in 5 minutes,
  5 attempts, 30 s resend cooldown, per-number and per-IP hourly caps. Staff login is only for pre-registered staff and
  responds identically for unknown numbers (no enumeration).
- Tokens: 15-minute RS256 access token in browser memory; 30-day refresh token in an httpOnly, SameSite=Strict cookie on
  the app's own origin (the Next apps proxy `/api`), rotated on every use with reuse detection (a replayed token revokes
  the whole session family). Cookie endpoints require the `x-aci-client` header (CSRF). The mobile app sends
  `x-aci-client: mobile` instead: verify/refresh then return the refresh token in the response body (no cookie) and
  refresh/logout take it back in the body; the app keeps it in the device keychain/keystore (expo-secure-store).
- Roles: `SUPER_ADMIN`, `ADMIN`, `FINANCE`, `REVIEWER`, `UNIVERSITY_REP` (scoped to one university), `ATHLETE`.
- Files: private bucket; browser uploads straight to S3 via presigned POST pinned to key, type and size; the server
  verifies magic bytes before accepting; downloads are 5-minute presigned URLs after an access check; staff viewing an
  athlete's document is audit-logged. Signed agreements, MoUs and receipts cannot be deleted through the API.
- Webhooks: Razorpay HMAC, Cashfree timestamped HMAC, PayU reverse SHA-512 hash, DocuSign Connect HMAC — all over the raw
  body, all logged; payment amounts are cross-checked against the order.
- Audit: every staff mutation writes an `audit_logs` row (who, what, before/after, IP) in the owning service.
- Production guards: services refuse to boot with mock providers, dev OTP echo, or invalid config.

## Scheduled jobs (single-runner via Redis lock)

| Job | Where | When |
| --- | --- | --- |
| Award lifecycle (renewal due → open → overdue → suspended, completions, expired offers, retries, reminders) | application | daily 03:30 UTC (09:00 IST), `LIFECYCLE_CRON` |
| Payment reconciliation (missed webhooks, expiry) | payment | every 5 min |
| Envelope expiry | esign | hourly |
| Outbox relay | every service | every second |
| Notification delivery queue with exponential backoff | notification | every 2 s |

## Scaling

All services are stateless and can run multiple replicas behind the gateway; cron-style work is guarded by Redis locks
and row claiming uses `FOR UPDATE SKIP LOCKED`. Move to Kubernetes by turning each compose service into a Deployment
(the images, health endpoints `/health` and `/health/ready`, and env contract are already container-ready).

## Website campaign tracking (marketing service)

First-party only; no third-party pixels. The public site (`web-public`) and athlete portal (`web-student`) mount
`SiteTracker` (`packages/web-shared/src/tracking.tsx`), which keeps three cookies on the shared parent domain:
`aci_vid` (random visitor id), `aci_ft` / `aci_lt` (first / last touch: UTM params, gclid, fbclid, referrer, landing page),
and posts page views and tracked clicks to `POST /api/v1/marketing/ingest`. Nothing is collected with Do Not Track, Global
Privacy Control or the privacy-page opt-out (`aci_optout=1`). No IP addresses are stored.

- **Touches**: a page view becomes a touch when it carries campaign params / an ad click id, comes from another site, or is
  the visitor's first visit (direct). Same-campaign reloads within 30 min are ignored.
- **Identity**: after sign-in the portal calls `POST /api/v1/marketing/identify` (athlete token) to link the visitor id to
  the athlete; earlier page views are back-filled with the user id.
- **Conversions** come from the bus (signup, profile submitted, application submitted, admin fee paid) and get first-touch
  and last-touch (last non-direct) attribution from the touches of every visitor linked to the athlete before the
  conversion. A new link re-attributes; a 5-minute sweep covers the signup/identify race. Rules: `services/marketing-service/src/attribution.ts` (unit-tested).
- **Short links**: `https://<public site>/go/<code>` → Next rewrite → `GET /api/v1/marketing/r/:code` counts the click
  (bots and link-preview fetchers excluded) and 302s to the page with its UTM params plus `aci_link=<code>`.
- **Admin**: `/marketing` in the staff portal (SUPER_ADMIN): link builder, campaign report with funnel, recent conversions.
- **Retention**: page views, link clicks and never-signed-in visitors/touches older than `MARKETING_RETENTION_DAYS` (395) are deleted daily.

