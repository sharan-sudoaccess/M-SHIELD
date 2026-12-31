# Security

Use synthetic data during evaluation. Keep the service on loopback. All users share one workspace and can read notes. Analysts can download every active case's evidence. Attachments are stored as supplied without malware scanning or application-level encryption. Treat downloads as untrusted. Archived records, audit details and backups can retain personal information indefinitely.

Keep .env, database volumes and exports private. The runtime database account has restricted table grants. The migrator needs root on a dedicated instance. Administrators with database access can change history. No independent security audit has been performed.

Only import authorized findings. Review imported descriptions and remediation text before saving. Treat PDFs and delivery endpoints as sensitive. Optional outbound digests expose incident IDs, deadlines, priority and deadline state to configured recipients.

## Reporting

Use [GitHub private vulnerability reporting](https://github.com/sharan-sudoaccess/M-SHIELD/security/advisories/new). Please keep details out of public issues. Include the affected revision, impact and a minimal reproduction using synthetic data. Never send real evidence or credentials.
