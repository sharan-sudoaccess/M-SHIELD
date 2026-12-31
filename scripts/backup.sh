#!/usr/bin/env bash
set -euo pipefail
umask 077
mkdir -p backups
file="backups/mshield-$(date -u +%Y%m%dT%H%M%SZ).sql"
set -C
docker compose exec -T db sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump -uroot --single-transaction --no-tablespaces --set-gtid-purged=OFF mshield' >"$file.partial"
mv "$file.partial" "$file"
echo "$file"
