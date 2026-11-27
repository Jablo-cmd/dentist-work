# 30 — Operations runbook (free-tier stage)

Status: written 2026-11-27. Nothing here has been exercised against real patient data. The scheduled workflows below
have **not run yet** (they need secrets/variables only the owner can add).

## 1. What the free tier can and cannot give

Supabase free: no automated backups, no point-in-time recovery, auto-pause after inactivity. Vercel Hobby: no SLA.
Before real patient data, move to paid plans (Supabase Pro: daily backups + PITR add-on; see doc 29 upgrade path).
No RPO/RTO has been agreed with a client; the figures below are what this setup technically achieves.

## 2. Backups (stopgap)

- `.github/workflows/backup.yml`: daily encrypted `pg_dump` (via `ops/backup.sh`), restore-verified into a throw-away
  PostgreSQL 17, kept 14 days as a private Actions artifact. Achievable RPO ≈ 24 h. Imaging files in the bucket are NOT covered.
- To enable: add repository secrets `BACKUP_DATABASE_URL` (owner-role session-pooler URL, port 5432) and
  `BACKUP_PASSPHRASE` (long random; store a copy in a password manager, a lost passphrase makes backups unusable),
  then set repository variable `BACKUP_ENABLED=true` and run the workflow once manually.
- Once real patient data exists, do not keep dumps in GitHub artifacts: ship them to encrypted, access-controlled storage (doc 17).
- Restore: `ops/restore.sh` (and `ops/restore-drill.sh` for a rehearsal). Decrypt first:
  `openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -in X.dump.enc -out X.dump -pass file:passfile`.

## 3. Monitoring

- `.github/workflows/uptime.yml`: every 15 min GET of `/api/v1/health/ready`; a failure emails the repo owner.
  Enable by setting variable `UPTIME_URL` to the custom-domain URL. Note a free Supabase project that auto-pauses will fail this check.
- Application errors: Vercel runtime logs (`get_runtime_errors` / dashboard). Audit trail: `audit_events` table.

## 4. Deploy and rollback

- Vercel build runs `prisma migrate deploy` with the owner role. Each migration from `20261127090000` on ships a
  `rollback.sql` next to it (enforced by `migrations-guard.spec.ts`); apply it as owner, then
  `prisma migrate resolve --rolled-back <name>`. Roll the application back by promoting the previous Vercel deployment.
- Migrations that add indexes lock writes briefly; on large tables use `CREATE INDEX CONCURRENTLY` outside a transaction.

## 5. Secret rotation

Rotate in the provider, update the Vercel env var (sensitive), redeploy by a real commit.
MFA encryption key rotation (no user impact):

1. Generate a new key: `openssl rand -base64 32`.
2. In Vercel set `MFA_PREVIOUS_KEYS=<oldId>:<old key>` (the old key keeps its id, default `k1`), `MFA_ENCRYPTION_KEY=<new key>`, `MFA_KEY_ID=<newId>` (e.g. `k2`). Redeploy with a real commit. Users keep signing in.
3. Run `pnpm --filter @dpms/api mfa:reencrypt -- --dry-run`, then without `--dry-run`, with the same env and the production `DATABASE_URL`. It prints counts only and writes an `mfa.keys.reencrypted` audit event.
4. When it reports `rotated=0` and `failed=0`, remove the old entry from `MFA_PREVIOUS_KEYS` and redeploy.
   If the old key is lost before step 3, those users must re-enrol (an administrator resets their device). DB passwords: `ALTER ROLE`, then update `DATABASE_URL` / `MIGRATE_DATABASE_URL`.

## 6. Incident outline

1. Contain (revoke sessions: `UPDATE sessions SET "revokedAt"=now()`, disable account, rotate secrets). 2) Preserve audit and
   logs. 3) Assess whether personal information was accessed. 4) Under POPIA s22 notify the Information Regulator and affected
   people as soon as reasonably possible — the owner/legal decides; no legal process is encoded here. 5) Post-incident review.

## 7. Accepted advisories

- `btree_gist` lives in `public` (Supabase "extension in public" warning). Moving it risks breaking fresh-database/CI
  migrations that reference its operators; accepted, revisit with a migration that relocates it plus a CI run.
- Supabase API roles (`anon`/`authenticated`) hold no grants on application tables; the app connects only as `dpms_app`.

## 8. Platform owner

See docs/31. Grant with `pnpm --filter @dpms/api admin:grant-platform-owner <email>` (needs the production `DATABASE_URL`; it is not available in the web app). Review `platform.organisation_enter` audit events per organisation.
