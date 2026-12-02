# Deploying website campaign tracking (marketing-service)

All steps are additive: the change adds a new service and database. Existing services only gain a gateway route
(`/api/v1/marketing`) and a new consumer queue (`marketing.events`) on the existing exchange, and the existing
events are unchanged. **Do not run any of this on the live VPS without the owner's OK.**

## 1. Database (once)

The Postgres init script only runs on an empty volume, so create the role and database by hand, reusing the same
script (it skips anything that already exists):

```sh
docker cp infra/postgres/init/01-create-service-databases.sh <postgres-container>:/tmp/create-dbs.sh
docker exec -e ACI_SERVICES=marketing -e ACI_SERVICE_DB_PASSWORD="$SERVICE_DB_PASSWORD" <postgres-container> sh /tmp/create-dbs.sh
```

## 2. Settings (`.env` on the server)

```
MARKETING_DATABASE_URL=postgresql://aci_marketing:<service db password>@postgres:5432/aci_marketing?schema=public
MARKETING_SERVICE_URL=http://marketing-service:4010
MARKETING_TRACKING_ENABLED=true
MARKETING_RETENTION_DAYS=395
```

The gateway needs `MARKETING_SERVICE_URL` (or it defaults to `http://localhost:4010`).

## 3. Compose

Add a `marketing-service` block next to `finance-service` in the server's compose file (see
`infra/docker/docker-compose.yml`), and add it to the migrator (`infra/docker/migrator.Dockerfile`, `migrate-all.sh`).

## 4. Order

1. Build `marketing-service`, the migrator, `api-gateway`, `web-public`, `web-student`, `web-admin`.
2. Run the migrator (creates the marketing tables; other services have no new migrations).
3. `up -d --no-deps marketing-service`, then `api-gateway`, then the three web apps.

The web apps already get `NEXT_PUBLIC_PUBLIC_SITE_URL` and `NEXT_PUBLIC_STUDENT_APP_URL` as build args. The tracker
derives the shared cookie domain (`alumniindia.com`) from them, so no new build args are needed.

## 5. Check

- `GET /health/ready` on the gateway lists `marketing: true`.
- Open `https://interested.alumniindia.com/?utm_source=test&utm_medium=test&utm_campaign=deploy_check` and confirm
  that a `touches` row appears in `aci_marketing`.
- Admin → Marketing shows the visit under `test / test / deploy_check`.

## Rollback

Stop `marketing-service` and set `MARKETING_TRACKING_ENABLED=false` (or roll back the web apps). The website keeps
working without it: tracking calls fail silently, and no other service depends on it.
