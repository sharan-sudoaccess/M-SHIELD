# Operations

## Configuration

Use a dedicated MySQL instance. Run commands from the repository root. The [quickstart](../README.md) uses Docker Compose. The database has no host port. The migrator uses a local MySQL socket and exits after provisioning. The web container receives the runtime database password and MFA key. It does not receive the root or bootstrap password.

- Set PORT in .env before startup to change the host port. Open the matching localhost address.
- The admin password bootstraps the first account only. Replacing .env does not rotate existing credentials.
- For startup errors, check `docker compose logs migrate app` privately. Verify the database volume belongs to this installation. Never publish resolved Compose configuration or credentials.
- Stop writes and take a backup before upgrading. Use `docker compose up -d --build` after reviewing the changelog. Check `curl -f http://localhost:3000/api/health` and sign in.

## Upgrading to 0.3.0

1. Stop writes and run `./scripts/backup.sh` before changing versions. Keep the backup and the original configuration private.
2. Update the source in the same Compose project. Retain the existing database volume and .env. Do not rerun the new-install initializer.
3. Run `./scripts/init-mfa.sh` from the project root on Linux with Bash, flock and OpenSSL. It appends MFA_KEY only if absent. New installs already have one. Back up this 64-character hex value separately from the SQL dump.
4. Run `docker compose up -d --build`. Migration 005 adds nullable account fields. Existing users keep password sign-in until they enroll. A missing or invalid key prevents setup and authenticator verification.
5. Sign in and open **Account security** using the lock icon. Check enrollment with a test account first. Confirm the assigned analyst can still download evidence. Other analysts lose access to that case's evidence in this version.

## Authenticator recovery

Setup expires after ten minutes. Use a time-synchronized authenticator. A code already used for setup or login cannot be reused. Wait for a fresh one. Enter a single-use recovery code instead of a six-digit code if the device is unavailable.

Keep at least two unused recovery codes when replacing a lost device. One is needed to sign in and a different one to disable the old authenticator. Under **Account security**, enter the password and a fresh code to disable MFA. This signs out all sessions. Sign in and enroll the replacement immediately. There is no administrator bypass. Resetting a password does not remove MFA.

If an installation key is lost, restore the original key from a protected copy. A newly generated key cannot decrypt an existing enrollment. Recovery codes still work independently. Losing the key, authenticator access and recovery codes can permanently lock an account out.

## Backup and recovery

Run `./scripts/backup.sh` while the database is running. Avoid concurrent migrations. The SQL file contains password and recovery code hashes, encrypted authenticator secrets, sessions, evidence and audit history. Store encrypted copies separately and periodically verify a restore.

For a recovery drill, use a **new project directory and distinct Compose project name**, an empty volume and a trusted backup from the matching revision. After generating the recovery .env, choose a free port and replace the new MFA_KEY with the original backed-up key before starting the app. Keep credentials out of command history.

```bash
export COMPOSE_PROJECT_NAME=mshield_recovery
./scripts/init.sh
# Edit the recovery .env privately to restore MFA_KEY and set a free PORT.
docker compose up -d --wait db
./scripts/restore.sh /absolute/path/to/backup.sql
docker compose up -d --build
```

The restore script refuses a nonempty target and clears restored sessions. Restoring a snapshot also restores password and MFA state from that date. A code consumed after the backup could become usable again. Review changed accounts and re-enroll affected users before returning the system to service. Use the account password from the backed-up system. Compare inventory counts, audit events and an attachment before switching over. Keep the original installation until recovery is verified.

## Native development

Use Node.js 24.12+ and MySQL 8 with a dedicated empty database named mshield. Generate .env using the quickstart script. Set MYSQL_ROOT_PASSWORD in that file to match the dedicated instance. For socket access add DB_SOCKET with the absolute socket path, or set DB_HOST and DB_PORT for local TCP. The migrator creates the mshield_app account if absent. Do not share it across installations.

```bash
npm ci
npm run build
node --env-file=.env backend/migrate.ts
MFA_KEY="$(sed -n 's/^MFA_KEY=//p' .env)" \
DB_PASSWORD="$(sed -n 's/^DB_PASSWORD=//p' .env)" \
DB_SOCKET="$(sed -n 's/^DB_SOCKET=//p' .env)" \
PORT="$(sed -n 's/^PORT=//p' .env)" npm start
```

The startup example uses a socket or default TCP on 127.0.0.1 port 3306. Export custom DB_HOST and DB_PORT separately. The runtime needs neither the root nor the bootstrap password.

## Legacy upgrade

Keep the original database intact. Restore only the eight original inventory tables and data to a separate dedicated test instance. Review keys against [001_inventory.sql](../database/migrations/001_inventory.sql) and check views and triggers before proceeding. The adoption guard checks table names only. Existing named views and incident triggers may be replaced. Review old grants separately. Never reuse the original credentials.

Run the native migration step with `ADOPT_LEGACY=yes DEMO=0 node --env-file=.env backend/migrate.ts`. Compare record counts and status history before switching. Existing analysts need separate login accounts. MySQL DDL commits implicitly. On partial failure, diagnose the failing migration and retry from a clean copy of the backup. Never edit applied migrations or their checksums.

## Upgrading from 0.3 to 1.0 RC

Use a separate recovery environment first. Keep the original .env, MFA_KEY, database volume and Compose project identity. Stop writes, run `./scripts/backup.sh`, and protect a copy of the old source with its deployment settings. Versions older than 0.3 also need the [MFA setup step](#upgrading-to-030).

From a Git checkout with a clean worktree, run after the release tag is available

```bash
git fetch origin --tags
git switch --detach v1.0.0-rc.1
docker compose up -d --build
docker compose ps -a
docker compose exec -T app node backend/refresh.ts
```

The migration job should exit successfully. Migration 006 adds advisory caching and fix verification. Migration 007 adds handoff fields. Both preserve existing inventory. The final command counts eligible references offline. Verify sign-in, a known case and its attachments, current roles and the administrator review before accepting writes.

To roll back, stop the candidate, keep its volume untouched, and restore the pre-upgrade dump in a new project using the matching old source and original MFA key. Do not run an old migrator against the new schema. Changes made after the backup need manual reconciliation. Verify the restored copy before switching back.
