# Architecture

React and TypeScript render the dashboard. Express serves the built files and JSON API from the same origin. The session cookie is HTTP-only and valid for eight hours. Requests use a pooled MySQL connection and one transaction per operation. The API checks roles and validates input before writing. The application sets the actor on each authenticated transaction for incident history triggers.

```mermaid
erDiagram
  DEVICE ||--o{ APPLICATION : hosts
  APPLICATION ||--o{ APP_PERMISSION : requests
  PERMISSION ||--o{ APP_PERMISSION : describes
  APPLICATION ||--o{ VULNERABILITY : has
  VULNERABILITY ||--o{ INCIDENT : prompts
  ANALYST o|--o{ INCIDENT : handles
  ANALYST o|--o{ INCIDENT : proposed_owner
  ADVISORY_CACHE o|..o{ VULNERABILITY : matches_reference
  ANALYST o|--o| ACCOUNT : links
  ACCOUNT ||--o{ LOGIN_SESSION : uses
  INCIDENT ||--o{ INCIDENT_HISTORY : records
  INCIDENT ||--o{ CASE_NOTE : contains
  INCIDENT ||--o{ EVIDENCE : retains
  INCIDENT o|--o{ INCIDENT : duplicates
```

Activity stores the actor and record reference independently of the inventory. The admin view shows the latest 500 events. Archiving hides a record while retaining history. Incident updates require the current revision. Stale writes return HTTP 409.

## Risk and reporting

Application risk adds 3, 2 or 1 for each high, medium or low permission and 10, 6, 3 or 1 for each critical, high, medium or low finding. Fixed and accepted findings contribute zero. Scores below 12 are normal, 12–24 elevated and 25+ severe. This heuristic helps order reviews. It has no CVSS interpretation. Incident dates use UTC.

## Device import

Supply a JSON array of device objects or UTF-8 CSV with this header. Use Android or iOS and Active, Quarantined or Retired. The UI accepts up to 250 KB and the API validates up to 500 rows in a transaction. Imports create new records.

```csv
name,os_type,os_version,owner_name,department,status
Lab phone,Android,15,Example user,QA,Active
```

## References

- [Assessment imports, SLA tracking and reporting](workflows.md)

- [HTTP API](openapi.json)
- [Original inventory model](original-model.md) and [normalization notes](database-design.md) describe the legacy schema.
- [Migrations](../database/migrations) define the current schema.
