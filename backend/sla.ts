export const states = [
  "Overdue",
  "Due today",
  "On track",
  "Met",
  "Missed",
  "No target",
  "Unknown",
] as const;
export type Case = Record<string, any>;
export function sla(row: Case, today: string) {
  if (!row.due_date) return "No target";
  if (["Resolved", "Closed"].includes(row.status)) {
    if (!row.resolved_at) return "Unknown";
    return row.resolved_at.slice(0, 10) <= row.due_date ? "Met" : "Missed";
  }
  return row.due_date < today
    ? "Overdue"
    : row.due_date === today
      ? "Due today"
      : "On track";
}
export function summary(cases: Case[], today: string) {
  const counts = Object.fromEntries(states.map((s) => [s, 0]));
  for (const row of cases) counts[sla(row, today)]++;
  const completed = counts.Met + counts.Missed;
  return {
    counts,
    rate: completed ? Math.round((100 * counts.Met) / completed) + "%" : "N/A",
  };
}
