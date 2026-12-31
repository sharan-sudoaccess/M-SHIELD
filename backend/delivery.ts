import nodemailer from "nodemailer";
import { z } from "zod";
import { sla, type Case } from "./sla.ts";
export function alerts(cases: Case[], today: string) {
  return cases
    .map((c) => ({
      id: c.incident_id,
      priority: c.priority,
      due: c.due_date,
      status: sla(c, today),
    }))
    .filter((c) => ["Due today", "Overdue"].includes(c.status));
}
export function message(items: ReturnType<typeof alerts>, date: string) {
  return {
    subject: "M-SHIELD | " + items.length + " deadlines | " + date + " UTC",
    text: items
      .map(
        (i) =>
          "INC-" + i.id + " | " + i.priority + " | " + i.status + " | " + i.due,
      )
      .join("\n"),
  };
}
export async function deliver(
  items: ReturnType<typeof alerts>,
  date: string,
  env: NodeJS.ProcessEnv,
) {
  if (!items.length) return;
  const { ALERT_WEBHOOK, SMTP_URL, ALERT_TO, ALERT_FROM } = env;
  if (!ALERT_WEBHOOK && !SMTP_URL) throw Error("Configure a delivery channel");
  if (ALERT_WEBHOOK && new URL(ALERT_WEBHOOK).protocol !== "https:")
    throw Error("HTTPS required");
  if (
    SMTP_URL &&
    (new URL(SMTP_URL).protocol !== "smtps:" ||
      !z.email().safeParse(ALERT_TO).success ||
      !z.email().safeParse(ALERT_FROM).success)
  )
    throw Error("Configure SMTPS, recipient and sender");
  const results = await Promise.allSettled([
    ALERT_WEBHOOK
      ? fetch(ALERT_WEBHOOK, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          redirect: "error",
          signal: AbortSignal.timeout(10000),
          body: JSON.stringify({ date, items }),
        }).then(async (response) => {
          await response.body?.cancel();
          if (!response.ok) throw Error("Delivery rejected");
        })
      : null,
    SMTP_URL
      ? nodemailer
          .createTransport({
            url: SMTP_URL,
            disableFileAccess: true,
            disableUrlAccess: true,
            connectionTimeout: 10000,
          })
          .sendMail({ from: ALERT_FROM, to: ALERT_TO, ...message(items, date) })
      : null,
  ]);
  const failed = results.flatMap((r, i) =>
    r.status === "rejected" ? [i ? "email" : "webhook"] : [],
  );
  if (failed.length) throw Error("Failed delivery: " + failed.join(", "));
}
