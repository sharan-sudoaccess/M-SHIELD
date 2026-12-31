import { connect } from "./db.ts";
import { alerts, deliver } from "./delivery.ts";
import type { RowDataPacket } from "mysql2";
const pool = connect();
try {
  const today = new Date().toISOString().slice(0, 10);
  const [cases] = await pool.query<RowDataPacket[]>(
    "SELECT incident_id,priority,status,due_date FROM incident WHERE archived_at IS NULL AND status IN ('Open','Investigating') AND due_date<=UTC_DATE() ORDER BY due_date,incident_id",
  );
  const items = alerts(cases, today);
  if (process.argv[2] === "--send") {
    await deliver(items, today, process.env);
    console.log("Delivered alerts:", items.length);
  } else console.log(JSON.stringify({ date: today, items }, null, 2));
} catch (e) {
  const msg = (e as Error).message;
  console.error(
    /^(Configure |HTTPS required|Failed delivery:)/.test(msg)
      ? msg
      : "Unable to prepare deadline digest. Check configuration.",
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
