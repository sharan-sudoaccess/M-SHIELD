import { z } from "zod";
import { rows, type DB } from "./db.ts";
import { admin, audit, Fault, type User } from "./models.ts";
export const range = z.strictObject({
  from: z.iso.date().min(10),
  to: z.iso.date().min(10),
});
export async function review(c: DB, user: User, body: unknown) {
  admin(user);
  const { from, to } = range.parse(body);
  if (
    from < "1000-01-01" ||
    to > new Date().toISOString().slice(0, 10) ||
    from > to ||
    Date.parse(to) - Date.parse(from) > 365 * 86400000
  )
    throw new Fault(422, "Choose up to 366 days ending today or earlier.");
  const events = await rows(
    c,
    "SELECT id,created_at,actor,entity,record_id,action FROM activity WHERE created_at>=? AND created_at<DATE_ADD(?,INTERVAL 1 DAY) ORDER BY id LIMIT 10001",
    [from, to],
  );
  if (events.length > 10000)
    throw new Fault(422, "More than 10,000 events. Choose a shorter interval.");
  const [counts] = await rows(
    c,
    `SELECT
 (SELECT COUNT(*) FROM account WHERE enabled=1) AS enabled_accounts,
 (SELECT COUNT(*) FROM account WHERE enabled=1 AND mfa_secret IS NULL) AS without_mfa,
 (SELECT COUNT(*) FROM incident WHERE archived_at IS NULL AND status IN ('Open','Investigating') AND due_date IS NULL) AS missing_deadline,
 (SELECT COUNT(*) FROM incident WHERE archived_at IS NULL AND status IN ('Open','Investigating') AND assigned_analyst_id IS NULL) AS unassigned,
 (SELECT COUNT(*) FROM vulnerability WHERE archived_at IS NULL AND state='Fixed' AND verified_at IS NULL) AS unverified_fixes`,
  );
  await audit(c, user, "accounts", user.id, "Generated review", {
    from,
    to,
    events: events.length,
  });
  return { generated: new Date().toISOString(), from, to, counts, events };
}
