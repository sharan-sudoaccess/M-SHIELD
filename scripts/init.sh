#!/usr/bin/env bash
set -euo pipefail
umask 077
set -C
{
 printf 'MYSQL_ROOT_PASSWORD=%s\n' "$(openssl rand -hex 32)"
 printf 'DB_PASSWORD=%s\n' "$(openssl rand -hex 32)"
 printf 'MFA_KEY=%s\n' "$(openssl rand -hex 32)"
 printf 'ADMIN_PASSWORD=%s\n' "$(openssl rand -hex 16)"
 printf 'DEMO=%s\nPORT=3000\n' "${DEMO:-0}"
} >.env
echo 'Saved credentials in .env (owner only). Keep this file private.'
