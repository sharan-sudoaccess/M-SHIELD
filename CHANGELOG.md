# Changelog

## 0.3.0 — 2026-12-31

- Added optional authenticator enrollment, eight single-use recovery codes and session revocation on MFA changes.
- Restricted evidence access to administrators and the assigned analyst. Logged download requests and extended request limits to password and MFA changes.
- Added an isolated backup recovery drill that verifies a restored authenticator login.
- Added migration 005 and a [key initialization step](docs/operations.md#upgrading-to-030) for existing deployments.

## 0.2.0 — 2026-12-31

- Added administrator review and duplicate checks for CSV and JSON assessment imports.
- Added UTC deadline filters, team alerts and on-time resolution metrics.
- Added optional email and HTTPS webhook digests and an aggregate executive PDF.
- Existing v0.1.0 installations can rebuild with their existing database and configuration. No new schema migration is required. Delivery is disabled unless explicitly invoked.

## 0.1.0 — 2026-12-31

- Replaced the reset-based demo with versioned MySQL migrations and optional sample records.
- Added a React dashboard, searchable inventory, device import, exports and reports.
- Added role-based accounts, session revocation and an activity log.
- Added assignments, overdue tracking, duplicate references, notes, evidence and incident revisions.
- Added Compose, local setup, backup and recovery instructions, and integration tests.

The original eight-table schema requires an explicit [upgrade](docs/operations.md).
