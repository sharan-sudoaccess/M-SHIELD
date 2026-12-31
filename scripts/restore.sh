#!/usr/bin/env bash
set -euo pipefail
file=${1:?Supply a trusted backup file}
test -s "$file"
docker compose exec -T db sh -ec '
export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
count=$(mysql -uroot -Nse "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()" mshield)
if [ "$count" != 0 ]; then echo "Restore requires an empty database" >&2; exit 1; fi
mysql -uroot mshield
mysql -uroot mshield -e "DELETE FROM login_session"
' <"$file"
