import { z } from "zod";
import { write, type DB } from "./db.ts";
import {
  id,
  admin,
  audit,
  canWork,
  existing,
  Fault,
  type User,
} from "./models.ts";
export const transfer = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("request"),
    revision: id,
    to: id,
    reason: z.string().trim().min(1).max(500),
  }),
  z.strictObject({ action: z.enum(["approve", "cancel"]), revision: id }),
]);
export async function handoff(c: DB, u: User, n: number, input: unknown) {
  const data = transfer.parse(input);
  const old = await existing(c, "incidents", n);
  canWork(u, old.assigned_analyst_id);
  if (data.revision !== old.revision)
    throw new Fault(409, "Case changed. Refresh and reopen it.");
  if (!["Open", "Investigating"].includes(old.status))
    throw new Fault(422, "Choose an active case");
  let owner = old.assigned_analyst_id,
    request = null,
    reason = null;
  if (data.action === "request") {
    if (old.handoff_to)
      throw new Fault(409, "Cancel the pending handoff first");
    if (data.to === owner) throw new Fault(422, "Choose a different analyst");
    await existing(c, "analysts", data.to);
    request = data.to;
    reason = data.reason;
  } else {
    if (!old.handoff_to) throw new Fault(409, "No pending handoff");
    if (data.action === "approve") {
      admin(u);
      await existing(c, "analysts", old.handoff_to);
      owner = old.handoff_to;
    }
  }
  await write(
    c,
    "UPDATE incident SET assigned_analyst_id=?,handoff_to=?,handoff_reason=?,handoff_by=?,revision=revision+1 WHERE incident_id=?",
    [owner, request, reason, request ? u.username : null, n],
  );
  await audit(c, u, "incidents", n, "Handoff " + data.action, {
    from: old.assigned_analyst_id,
    to: request ?? old.handoff_to,
    reason: reason ?? old.handoff_reason,
  });
  return { ok: true };
}
