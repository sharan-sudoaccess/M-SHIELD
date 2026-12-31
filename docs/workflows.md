# Assessment and reporting guide

## Import an authorized assessment

Use a report you have permission to store. Create the device and application first. Sign in as an administrator and choose **Findings → Import report**. Select the installed application by name, version, device and ID. Choose a file, select **Preview findings** and expand each row to review its details. Confirm to save new findings as Open.

Use the [sample CSV](example-assessment.csv) or a JSON array in this format.

```json
[
  {
    "title": "Review log retention",
    "severity": "Medium",
    "discovered_date": "2026-06-12",
    "description": "Review the configured retention period.",
    "remediation": "Update the retention setting.",
    "cve_ref": null
  }
]
```

The first three fields are required. Severity must be Critical, High, Medium or Low. Use YYYY-MM-DD dates. Omit unused optional fields. Files are limited to 250 KB in the UI and 200 findings. Convert vendor-specific files into these columns first. Extra fields and invalid rows reject the batch.

Matching uses the selected application, trimmed case-insensitive title and discovery date. The first matching row wins. Existing active records are skipped, even when descriptions differ. To revise an existing finding, edit it directly. A changed application or changed duplicate result requires a new preview. Imports write the new records and audit entries together. The batch log includes the source digest and row counts.

## Resolution deadlines

![Deadline summary and report exports with synthetic cases](screenshots/reports.png)

Set the target in the incident's Due date field. The target runs through the end of that UTC day. Active cases show On track, Due today or Overdue. Resolved and closed cases show Met or Missed using the stored resolution timestamp. Reopening a case returns it to the active queue. Changing a target recalculates the result. This is a snapshot of current records, not a historical compliance ledger.

Cases without a deadline show No target. Completed cases with a target but no resolution timestamp show Unknown. The on-time rate is Met divided by Met plus Missed, rounded to a whole percent. An empty denominator shows no measured resolutions. Archived cases are excluded.

The bell lists team deadlines from the current workspace. Refresh to pick up another user's changes. Reports links the counts to filtered cases. Its PDF contains aggregate counts only and can be downloaded by any signed-in user.

## Optional delivery

The digest command reads current team deadlines. It sends nothing by default. Preview it on a running Compose installation with

```bash
docker compose exec -T app node backend/notify.ts
```

For delivery, set one or both channels in a private environment file named `.env.alerts` with permissions 600. Use an operator-controlled HTTPS endpoint or an SMTPS account with a single sender and recipient. Replace the examples and omit unused settings. URL-encode special characters in SMTP credentials.

```dotenv
ALERT_WEBHOOK=https://notifications.example.org/private-endpoint
SMTP_URL=smtps://user:password@mail.example.org:465
ALERT_FROM=alerts@example.org
ALERT_TO=team@example.org
```

After checking the destination, run the following from the project directory. The file stays out of the app container and is passed only to this one-off process.

```bash
docker compose run --rm --no-deps --env-from-file .env.alerts app node backend/notify.ts --send
```

Each call sends one digest per configured channel if there are overdue or due-today cases. The webhook receives JSON with a UTC date and an items array containing id, priority, due and status. Email carries the same data. No notes, identities, titles or evidence are included. Redirects are rejected.

Use a local scheduler to run once daily if desired. The project includes no background scheduler or delivery ledger. Repeating a run repeats the message. If one channel fails, check the reported channel before retrying to avoid duplicates.

## Team handoffs and calendar export

From an active incident, the assigned analyst or an administrator can request another analyst and record a reason. Save case edits before requesting. Use **Reports → Pending handoffs** to review requests. Only administrators approve. The current analyst or an administrator can cancel. An approval transfers ownership and evidence access. Pending handoffs block resolution and direct reassignment. Reasons are workspace-visible, so do not include confidential evidence.

**Reports → Export deadlines** downloads a private all-day calendar snapshot containing case IDs and due dates only. Import the .ics file in a calendar you control. It does not sync future edits.

## Administrator review

In Reports, select an inclusive UTC range of at most 366 days and choose **Generate review**. Export event metadata as CSV or the combined review as JSON. A request above 10,000 events is refused. The export omits event detail payloads, attachments and case notes, but includes usernames and record IDs. Store exports privately.

The snapshot counts enabled accounts, missing MFA enrollment, active incidents without a deadline or assignee and unverified fixes **at generation time**. Only the event list is date-filtered. Each generation records an audit event after reading the selected events. These operational checks do not establish compliance with a framework.
