# Security

Read the [threat model](docs/threat-model.md) before evaluating the release candidate. Optional intelligence refresh sends recorded CVE IDs to NVD and FIRST. Leave it off for sensitive references.

Use synthetic data during evaluation. Keep the service on loopback. All users share one workspace and can read notes. Administrators and the currently assigned analyst can access case evidence. Download requests are logged. Attachments are stored as supplied without malware scanning or application-level encryption. Treat downloads as untrusted. Archived records, audit details and backups can retain personal information indefinitely.

Keep .env, database volumes and exports private. The runtime database account has restricted table grants. The migrator needs root on a dedicated instance. Administrators with database access can change history. No independent security audit has been performed.

Only import authorized findings. Review imported descriptions and remediation text before saving. Treat PDFs and delivery endpoints as sensitive. Optional outbound digests expose incident IDs, deadlines, priority and deadline state to configured recipients.

## Authentication

Authenticator enrollment is opt-in. M-SHIELD encrypts TOTP secrets using AES-256-GCM with a per-installation MFA_KEY, stores hashes of random single-use recovery codes and tracks accepted time steps. Setup QR codes are generated locally. Keep enrollment screens out of screenshots, support tickets and logs. Protect the key separately from SQL backups. Read the [recovery limitations](docs/operations.md#authenticator-recovery) before enrollment.

## Reporting

Use [GitHub private vulnerability reporting](https://github.com/sharan-sudoaccess/M-SHIELD/security/advisories/new). Please keep details out of public issues. Include the affected revision, impact and a minimal reproduction using synthetic data. Never send real evidence or credentials.
