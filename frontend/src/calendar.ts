import { active, type Row } from "./data.ts";
export function calendar(incidents: Row[]) {
  const stamp =
    new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const events = incidents
    .filter((r) => active(r) && r.due_date)
    .flatMap((r) => [
      "BEGIN:VEVENT",
      "UID:incident-" +
        r.incident_id +
        "-" +
        r.created_at.slice(0, 10) +
        "@mshield.local",
      "DTSTAMP:" + stamp,
      "DTSTART;VALUE=DATE:" + r.due_date.replaceAll("-", ""),
      "SUMMARY:M-SHIELD case " + r.incident_id + " due",
      "CLASS:PRIVATE",
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    ]);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//M-SHIELD//Deadlines//EN",
    ...events,
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
