#!/usr/bin/env bash
set -euo pipefail
umask 077
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export TEST_KEY="$work/test.key" NODE_EXTRA_CA_CERTS="$work/test.crt"
openssl req -x509 -newkey rsa:2048 -nodes -keyout "$TEST_KEY" -out "$NODE_EXTRA_CA_CERTS" \
  -days 1 -subj /CN=localhost -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1' 2>/dev/null
timeout 25 node tests/delivery.mjs
