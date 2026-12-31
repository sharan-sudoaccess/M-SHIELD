# Operations

## Configuration

Use a dedicated MySQL instance. Run commands from the repository root. The [quickstart](../README.md) uses Docker Compose. The database has no host port. The migrator uses a local MySQL socket and exits after provisioning. The web container receives only the runtime database password.

- Set PORT in .env before startup to change the host port. Open the matching localhost address.
- The admin password bootstraps the first account only. Replacing .env does not rotate existing credentials.
- For startup errors, check `docker compose logs migrate app` privately. Verify the database volume belongs to this installation. Never publish resolved Compose configuration or credentials.
- Stop writes and take a backup before upgrading. Use `docker compose up -d --build` after reviewing the changelog. Check `curl -f http://localhost:3000/api/health` and sign in.

## Backup and recovery

Run `./scripts/backup.sh` while the database is running. Avoid concurrent migrations. The SQL file contains account hashes, sessions, evidence and audit history. Store encrypted copies separately and periodically verify a restore.

For a recovery drill, use a **new project directory and distinct Compose project name**, an empty volume and a trusted backup from the matching revision. Choose a free port in the new .env.

```bash
export COMPOSE_PROJECT_NAME=mshield_recovery
./scripts/init.sh
docker compose up -d --wait db
./scripts/restore.sh /absolute/path/to/backup.sql
docker compose up -d --build
```

The restore script refuses a nonempty target and clears restored sessions. Use the account password from the backed-up system. Compare inventory counts, audit events and an attachment before switching over. Keep the original installation until recovery is verified.

## Native development

Use Node.js 24.12+ and MySQL 8 with a dedicated empty database named mshield. Generate .env using the quickstart script. Set MYSQL_ROOT_PASSWORD in that file to match the dedicated instance. For socket access add DB_SOCKET with the absolute socket path, or set DB_HOST and DB_PORT for local TCP. The migrator creates the mshield_app account if absent. Do not share it across installations.

```bash
npm ci
npm run build
node --env-file=.env backend/migrate.ts
DB_PASSWORD="$(sed -n 's/^DB_PASSWORD=//p' .env)" \
DB_SOCKET="$(sed -n 's/^DB_SOCKET=//p' .env)" \
PORT="$(sed -n 's/^PORT=//p' .env)" npm start
```

The startup example uses a socket or default TCP on 127.0.0.1 port 3306. Export custom DB_HOST and DB_PORT separately. The runtime needs neither the root nor the bootstrap password.

## Legacy upgrade

Keep the original database intact. Restore only the eight original inventory tables and data to a separate dedicated test instance. Review keys against [001_inventory.sql](../database/migrations/001_inventory.sql) and check views and triggers before proceeding. The adoption guard checks table names only. Existing named views and incident triggers may be replaced. Review old grants separately. Never reuse the original credentials.

Run the native migration step with `ADOPT_LEGACY=yes DEMO=0 node --env-file=.env backend/migrate.ts`. Compare record counts and status history before switching. Existing analysts need separate login accounts. MySQL DDL commits implicitly. On partial failure, diagnose the failing migration and retry from a clean copy of the backup. Never edit applied migrations or their checksums.
