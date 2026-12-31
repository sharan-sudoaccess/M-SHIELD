#!/usr/bin/env bash
# Run against the disposable CI demo only, with no concurrent writers.
set -euo pipefail
umask 077
test -s "${RECOVERY_FIXTURE:?Run the browser test first}"
target="mshield_drill_$(openssl rand -hex 10)"
snapshot() {
  docker compose exec -T db sh -ec 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot -N -B mshield' <<'SQL'
SELECT COUNT(*) FROM migration;
SELECT COUNT(*) FROM advisory_cache;
SELECT COUNT(*) FROM vulnerability WHERE verified_at IS NOT NULL;
SELECT COUNT(*) FROM incident WHERE handoff_to IS NOT NULL;
SELECT COUNT(*) FROM device;
SELECT COUNT(*) FROM application;
SELECT COUNT(*) FROM permission;
SELECT COUNT(*) FROM app_permission;
SELECT COUNT(*) FROM analyst;
SELECT COUNT(*) FROM vulnerability;
SELECT COUNT(*) FROM incident;
SELECT COUNT(*) FROM activity;
SELECT COUNT(*) FROM incident_history;
SELECT COUNT(*) FROM case_note;
SELECT COUNT(*) FROM account;
SELECT COUNT(*) FROM account WHERE mfa_secret IS NOT NULL;
SELECT COUNT(*) FROM evidence;
SELECT id, SHA2(content,256)=digest, digest FROM evidence ORDER BY id;
SQL
}
test "$(docker compose exec -T db sh -ec 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot -Nse "SELECT demo FROM settings WHERE id=1" mshield')" = 1
original=$(snapshot)
test "$(docker compose exec -T db sh -ec 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot -Nse "SELECT COUNT(*) FROM evidence WHERE SHA2(content,256)<>digest" mshield')" = 0
dump=$(./scripts/backup.sh)
export COMPOSE_PROJECT_NAME="$target"
export PORT=13957
trap 'docker compose -p "$target" down -v' EXIT
docker compose up -d --wait db
./scripts/restore.sh "$dump"
test "$(snapshot)" = "$original"
test "$(docker compose exec -T db sh -ec 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot -Nse "SELECT COUNT(*) FROM login_session" mshield')" = 0
if ./scripts/restore.sh "$dump"; then echo "Nonempty target accepted" >&2; exit 1; fi
docker compose up -d --build
curl -fsS --retry 10 --retry-all-errors --retry-delay 2 "http://127.0.0.1:$PORT/api/health"
node tests/recovery.ts "$RECOVERY_FIXTURE"
echo 'Recovery passed: records match, sessions cleared, overwrite refused, migrations and runtime account verified.'
