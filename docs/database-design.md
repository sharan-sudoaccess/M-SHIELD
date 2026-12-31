> Historical reference for the original eight tables. See [current architecture](architecture.md).

## Normalization (to 3NF) — brief explanation

The schema is normalized to **Third Normal Form**:

- **1NF** — every column holds a single atomic value; there are no repeating
  groups. An app's many permissions are *not* stored as a comma-list on
  `application`; they live as individual rows in `app_permission`.
- **2NF** — every non-key attribute depends on the *whole* primary key. The
  only composite key is `app_permission(app_id, permission_id)`, and that table
  holds no attributes beyond the key, so there are no partial dependencies.
- **3NF** — no transitive dependencies. A permission's `risk_level` depends on
  the permission, so it lives in `permission`, not duplicated on every app that
  requests it. Likewise an analyst's details sit in `analyst`, referenced from
  `incident` by key only. Volatile audit data is split into
  `incident_history` so updating an incident never causes update anomalies.
