import PDFDocument from "pdfkit";
import { rows, type DB } from "./db.ts";
import { summary } from "./sla.ts";
export async function report(c: DB) {
  const today = new Date().toISOString().slice(0, 10);
  const cases = await rows(
    c,
    "SELECT status,due_date,resolved_at FROM incident WHERE archived_at IS NULL",
  );
  const { counts, rate } = summary(cases, today);
  const findings = await rows(
    c,
    "SELECT severity,COUNT(*) AS total FROM vulnerability WHERE archived_at IS NULL AND state IN ('Open','In progress') GROUP BY severity",
  );
  const open = cases.filter((x) =>
    ["Open", "Investigating"].includes(x.status),
  ).length;
  const doc = new PDFDocument({
    size: "A4",
    margin: 0,
    info: { Title: "M-SHIELD | Executive summary" },
  });
  const chunks: Buffer[] = [];
  const result = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (x) => chunks.push(x));
    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));
  });
  const ink = "#11283a",
    muted = "#456073",
    green = "#00745d";
  function label(
    s: string,
    x: number,
    y: number,
    size = 12,
    color = ink,
    bold = false,
  ) {
    doc
      .font(bold ? "Helvetica-Bold" : "Helvetica")
      .fontSize(size)
      .fillColor(color)
      .text(s, x, y, { lineBreak: false });
  }
  doc.rect(0, 0, 596, 146).fill(ink);
  label("M-SHIELD   /   MOBILE SECURITY", 40, 32, 11, "#66dfbf", true);
  label("Executive summary", 40, 67, 29, "white", true);
  label(today + "   /   UTC   /   Current workspace", 40, 112, 11, "#b6cbd8");
  [
    [open, "Active incidents"],
    [counts.Overdue, "Overdue"],
    [rate, "SLA met"],
  ].forEach(([value, title], i) => {
    const x = 40 + 175 * i;
    doc.roundedRect(x, 172, 164, 80, 6).fill("#edf5f5");
    label(
      String(value),
      x + 14,
      183,
      25,
      i === 1 && value ? "#ac3441" : green,
      true,
    );
    label(String(title), x + 14, 221, 12, muted);
  });
  label("Unresolved findings", 40, 285, 18, ink, true);
  const total = findings.reduce((s, x) => s + Number(x.total), 0);
  ["Critical", "High", "Medium", "Low"].forEach((level, i) => {
    const y = 330 + i * 34,
      n = Number(findings.find((x) => x.severity === level)?.total || 0);
    label(level, 40, y);
    label(String(n), 495, y, 12, ink, true);
    doc.rect(136, y + 1, 330, 10).fill("#e6edef");
    if (n)
      doc
        .rect(136, y + 1, (330 * n) / total, 10)
        .fill(["#ba3447", "#c35b23", "#3474a0", green][i]);
  });
  label("Resolution deadlines", 40, 488, 18, ink, true);
  Object.entries(counts).forEach(([name, n], i) => {
    const y = 531 + i * 25;
    label(name, 40, y);
    label(String(n), 495, y, 12, ink, true);
    doc.rect(40, y + 16, 515, 0.6).fill("#d9e3eb");
  });
  label(
    "SLA met = on-time resolutions divided by completed cases with known targets and times.",
    40,
    738,
    10,
    muted,
  );
  label(
    "Deadlines run through the end of the UTC date. Archived records are excluded.",
    40,
    756,
    10,
    muted,
  );
  label("INTERNAL   /   AGGREGATE DATA", 40, 799, 9, green, true);
  doc.end();
  return result;
}
