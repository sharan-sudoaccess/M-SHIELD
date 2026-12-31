import test from "node:test";
import assert from "node:assert/strict";
import { summary, sla } from "../backend/sla.ts";
import { alerts, deliver, message } from "../backend/delivery.ts";
import { parseReport } from "../backend/assessment.ts";
const today = "2026-06-12";
const item = {
  incident_id: 7,
  status: "Open",
  priority: "High",
  due_date: today,
  title: "Personal details",
};
test("UTC deadline boundaries and completion denominator", () => {
  const met = { ...item, status: "Closed", resolved_at: today + " 23:59:59" };
  const missed = { ...met, resolved_at: "2026-06-13 00:00:00" };
  assert.equal(sla(item, today), "Due today");
  assert.equal(sla(met, today), "Met");
  assert.equal(sla(missed, today), "Missed");
  assert.equal(sla({ ...met, resolved_at: null }, today), "Unknown");
  assert.equal(
    summary([met, missed, item, { ...met, due_date: null }], today).rate,
    "50%",
  );
  assert.equal(summary([item], today).rate, "N/A");
});
test("digest excludes closed cases and private text, rejects insecure channels", async () => {
  const items = alerts(
    [item, { ...item, status: "Resolved" }, { ...item, due_date: null }],
    today,
  );
  assert.equal(items.length, 1);
  assert.ok(
    !JSON.stringify([items, message(items, today)]).includes(item.title),
  );
  await assert.rejects(
    deliver(items, today, { ALERT_WEBHOOK: "http://example.invalid" }),
    /HTTPS/,
  );
  await assert.rejects(
    deliver(items, today, { SMTP_URL: "smtp://example.invalid" }),
    /SMTPS/,
  );
});
test("CSV quoting, strict columns and bounded batches", () => {
  const row = {
    title: "Example, finding",
    severity: "Low",
    discovered_date: today,
  };
  assert.equal(
    parseReport(
      "csv",
      'title,severity,discovered_date\n"Example, finding",Low,' + today,
    )[0].title,
    row.title,
  );
  assert.throws(() =>
    parseReport(
      "csv",
      "title,title,severity,discovered_date\nA,B,Low," + today,
    ),
  );
  assert.throws(() =>
    parseReport("json", JSON.stringify(Array(201).fill(row))),
  );
});
import { calendar } from "../frontend/src/calendar.ts";
test("calendar omits private fields, unscheduled and completed cases", () => {
  const row = {
    incident_id: 4,
    created_at: "2026-05-01",
    due_date: "2026-05-04",
    status: "Open",
    title: "confidential test name",
  };
  const result = calendar([
    row,
    { ...row, status: "Closed" },
    { ...row, due_date: null },
  ]);
  assert.equal(result.match(/BEGIN:VEVENT/g)?.length, 1);
  assert.ok(result.includes("DTSTART;VALUE=DATE:20260504\r\n"));
  assert.ok(!result.includes("confidential test name"));
  assert.ok(result.endsWith("END:VCALENDAR\r\n"));
});
