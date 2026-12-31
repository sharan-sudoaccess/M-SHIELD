import { parse } from "csv-parse/sync";
import { z } from "zod";
import { digest, rows, type DB } from "./db.ts";
import {
  admin,
  audit,
  existing,
  Fault,
  fields,
  id,
  save,
  type User,
} from "./models.ts";
export const assessment = z.strictObject({
  app_id: id,
  format: z.enum(["csv", "json"]),
  text: z.string().min(1).max(250000),
  confirmation: z.string().length(64).optional(),
});
const entry = fields.findings
  .omit({ verify_fix: true, state: true, app_id: true })
  .extend({
    description: fields.findings.shape.description.default(""),
    remediation: fields.findings.shape.remediation.default(""),
    cve_ref: fields.findings.shape.cve_ref.default(null),
  });
export function parseReport(format: string, text: string) {
  let raw;
  try {
    raw =
      format === "json"
        ? JSON.parse(text)
        : parse(text, {
            columns: (header: string[]) => {
              if (new Set(header).size !== header.length) throw Error();
              return header;
            },
            skip_empty_lines: true,
            bom: true,
          });
  } catch {
    throw new Fault(422, "Invalid report format or duplicate headers");
  }
  return z.array(entry).min(1).max(200).parse(raw);
}
export async function importReport(c: DB, u: User, body: unknown) {
  admin(u);
  const { app_id, format, text, confirmation } = assessment.parse(body);
  const entries = parseReport(format, text);
  const app = await existing(c, "apps", app_id);
  const matches = await rows(
    c,
    "SELECT title,discovered_date FROM vulnerability WHERE app_id=? AND archived_at IS NULL FOR UPDATE",
    [app_id],
  );
  const key = (x: Record<string, any>) =>
    x.discovered_date + "|" + x.title.trim().toLowerCase();
  const seen = new Set(matches.map(key));
  const preview = entries.map((x) => {
    const duplicate = seen.has(key(x));
    seen.add(key(x));
    return { ...x, duplicate };
  });
  const token = digest(JSON.stringify([app, preview]));
  if (!confirmation) return { preview, token };
  if (confirmation !== token)
    throw new Fault(409, "Application or findings changed. Preview again.");
  let count = 0;
  for (const { duplicate, ...v } of preview) {
    if (duplicate) continue;
    await save(c, u, "findings", null, {
      ...v,
      cve_ref: v.cve_ref || null,
      app_id,
      state: "Open",
    });
    count++;
  }
  await audit(c, u, "apps", app_id, "Imported assessment", {
    count,
    skipped: preview.length - count,
    sha256: digest(text),
  });
  return { count, skipped: preview.length - count };
}
