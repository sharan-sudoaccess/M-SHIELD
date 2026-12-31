#!/usr/bin/env bash
set -euo pipefail
test -f .env || { echo "Run scripts/init.sh for a new installation." >&2; exit 1; }
exec 9>>.env
flock -x 9
if grep -Eq '^[[:space:]]*(export[[:space:]]+)?MFA_KEY[[:space:]]*=' .env; then
 echo "MFA_KEY already present. Left unchanged."
 exit 0
fi
key=$(openssl rand -hex 32)
printf '\nMFA_KEY=%s\n' "$key" >&9
echo "Added MFA_KEY. Preserve this key separately from database backups."
