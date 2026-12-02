# Deploying website campaign tracking (marketing-service)

All steps are additive. The change adds a new service and database. Existing services only gain a gateway route
(`/api/v1/marketing`) and a new consumer queue (`marketing.events`) on the existing exchange; the existing events
and databases are unchanged. **Do not run any of this on the live VPS without the owner's OK.**

## Hostinger VPS runbook (compose project `aci`, code in /opt/aai)

The server's compose file `infra/docker/docker-compose.vps.yml` lives only on the server, so edit it in place
(it fills in database passwords from `.env` itself, so no secrets change hands). No `.env` change is needed:
`MARKETING_TRACKING_ENABLED` (true) and `MARKETING_RETENTION_DAYS` (395) have defaults.

0. **Branches**: fast-forward `v2` to `feat/campaign-tracking` and push. Then merge `v2` into `mobileapp` and push.
1. **Backup** to `/root/backups/marketing-<ts>/`: `docker-compose.vps.yml`, `REVISION`, and a tar of every file the
   deploy overwrites (`git diff --name-only <REVISION> <new>`).
2. **Code**: `git archive <new> <changed files> | tar -x -C /opt/aai`, then write the new commit into `REVISION`.
3. **Database** (the init script skips anything that exists; the container already has the passwords in its env):
   ```sh
   docker cp /opt/aai/infra/postgres/init/01-create-service-databases.sh aci-postgres-1:/tmp/create-dbs.sh
   docker exec -e ACI_SERVICES=marketing aci-postgres-1 sh -c 'sh /tmp/create-dbs.sh; rm /tmp/create-dbs.sh'
   ```
4. **Compose edits** in `docker-compose.vps.yml`:
   - `x-internal-env`: `MARKETING_SERVICE_URL: http://marketing-service:4010`
   - `migrator.environment`: `MARKETING_DATABASE_URL: postgresql://aci_marketing:${SERVICE_DB_PASSWORD}@postgres:5432/aci_marketing?schema=public`
   - a new service next to `finance-service`:
     ```yaml
     marketing-service:
       <<: *service
       build: { context: ../.., dockerfile: services/marketing-service/Dockerfile }
       environment:
         <<: *internal-env
         MARKETING_DATABASE_URL: postgresql://aci_marketing:${SERVICE_DB_PASSWORD}@postgres:5432/aci_marketing?schema=public
       volumes: ["../../env/keys/jwt-public.pem:/run/keys/jwt-public.pem:ro"]
     ```
     (copy the `volumes` line exactly from `finance-service`)
   - `api-gateway.depends_on`: add `marketing-service`
   - `docker compose ... config -q` must pass before going on.
5. **Build**: `migrator marketing-service api-gateway web-public web-student web-admin`.
6. **Migrate**: `up migrator` (only the marketing migration is pending; the other services report nothing to apply).
7. **Start**: `up -d --no-deps marketing-service`, wait for healthy, then `api-gateway` (a few seconds of API
   blip), then `web-public`, `web-student` and `web-admin` one at a time.
8. **Check**:
   - gateway `/health/ready` shows `marketing: true`
   - RabbitMQ queue `marketing.events` exists, bound to the 4 routing keys
   - opening `https://interested.alumniindia.com/?utm_source=deploy&utm_medium=check&utm_campaign=deploy_check` adds a `touches` row
   - Admin → Marketing loads for the super admin
   - `/go/<code>` redirects
   - afterwards, delete the `deploy_check` test rows

## Rollback

Restore the compose file and the overwritten files from the backup and rebuild/restart the gateway and the three
web apps, then `docker compose ... stop marketing-service`. The website also keeps working if only the marketing
service is stopped: tracking calls fail silently and nothing depends on it. The `aci_marketing` database can stay.

## Other environments

`infra/docker/docker-compose.yml` / `docker-compose.prod.yml`, `migrator.Dockerfile`, `migrate-all.sh`, the Postgres
init script and `.env.example` / `env/production.env.example` already include the service.
