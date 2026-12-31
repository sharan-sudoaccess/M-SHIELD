# Contributing

Start with a focused issue or pull request that describes a workflow and how to reproduce it. Use synthetic data. Follow [SECURITY.md](SECURITY.md) for sensitive reports.

## Local checks

Use Node.js 24.12+ and a fresh disposable demo installation from the [README](README.md). The tests create accounts, incidents and attachments. Never point them at a shared workspace.

```bash
npm ci
npm run build
./scripts/test-delivery.sh
npx playwright install chromium
node --env-file=.env tests/browser.ts
node --env-file=.env --test tests/*.test.ts
npm run format
```

Set CHROME to a local Chromium executable to reuse an installed browser. Rebuild and restart the app after source changes. Set SCREENSHOT=1 for the browser test only on a pristine synthetic demo to regenerate the README image.

Keep schema changes in new numbered migrations. Include upgrade and recovery notes. Update the [API reference](docs/openapi.json) with `node scripts/openapi.ts` after changing request schemas. Include role and failure cases in tests and explain any new runtime privileges. Contributions are licensed under the [MIT license](LICENSE).

## Recovery test

The CI job uses a fresh demo and a temporary account fixture. The browser test enrolls a disposable viewer. The recovery script backs up the demo and restores it under a random Compose project name on port 13957. It checks row counts, evidence digests, session cleanup, refusal to overwrite a populated target and an authenticator login. It removes the temporary project's volumes on exit. Use only synthetic data. Keep the temporary fixture private and delete it after testing.
