# Threat model for the 1.0 release candidate

This is a maintainer assessment for a single team evaluating M-SHIELD on a trusted Linux host. It has not been independently reviewed. Keep the service on loopback and use synthetic records. Internet-facing, hostile multi-tenant and regulated deployments are outside the tested scope.

## Assets and trust boundaries

- Browser users share one inventory. The browser crosses an HTTP boundary to Express. Every role check must be repeated in the API.
- The web process holds database access and the MFA key. The migrator holds MySQL root credentials. Both use the database socket. Host and Docker administrators are trusted.
- Database volumes and backups hold incident history, attachment content, names, credentials in hashed or encrypted form and session records. The key and backup require separate protection.
- Optional outbound operations cross the host boundary. Intelligence refresh discloses reference IDs to NVD and FIRST. Digests expose limited case metadata to configured recipients. The browser can export records to files outside the application.

## Failure cases and controls

| Scenario | Existing controls | Remaining exposure |
| --- | --- | --- |
| Lost account password or stolen session | Salted scrypt, optional TOTP, hashed session tokens, login limits and revocation | MFA is optional. An unlocked browser can expose shared records. No phishing-resistant sign-in. |
| Unauthorized ownership change | Server role checks, locked records, revision checks and administrator approval | Administrators can assign directly. A valid assignment gives access to all evidence on the case. |
| Malicious import or attachment | Strict schemas, import preview, size limits, text rendering and binary downloads | Files are not scanned. Notes and handoff reasons are visible across the workspace. |
| Cross-origin request | Host and Origin checks, JSON header requirement, strict cookie policy and CSP | Local HTTP lacks transport protection. No reverse proxy configuration is validated. |
| Missing or stale provider data | Fixed HTTPS endpoints, opt-in CLI, source timestamps and retained cache | Provider outages or incorrect CVE mapping can mislead a reviewer. The app cannot prove a product is affected. |
| Stale backup or lost MFA key | Disposable recovery test, cleared sessions, protected key instructions | Restoring a snapshot can restore prior credentials or consumed codes. Encrypted factors require the original key. |
| Abuse by an operator | Application audit entries and restricted database grants | Database administrators can alter history. There is no external tamper-resistant log. |
| Resource exhaustion | Bounded request sizes and database pool | The entire active inventory loads in memory. Attachment storage and retained archives have no overall quota. |

## Independent review requested before stable

Review authorization across account changes and handoffs, factor enrollment and recovery, backup confidentiality, data retention, import/export handling, notification destinations and migration privileges. Use isolated fixtures. Report concerns through [private reporting](../SECURITY.md). Record reviewer identity with consent, commit, scope, findings and retest status. Do not publish sensitive reproduction details.
