import { useState } from "react";
import { type Data, type Row, date, download, csv } from "./data.ts";
export function Intelligence({
  d,
  edit,
}: {
  d: Data;
  edit: (k: string, r: Row) => void;
}) {
  const [filter, set] = useState("Unresolved");
  const open = d.findings.filter(
    (f) => !["Fixed", "Accepted"].includes(f.state),
  );
  const groups: Record<string, Row[]> = {
    Unresolved: open,
    "KEV listed": open.filter((f) => f.kev_date),
    "Missing reference": open.filter((f) => !f.reference),
    "Refresh needed": open.filter((f) => f.reference && f.refresh),
    "Awaiting verification": d.findings.filter(
      (f) => f.state === "Fixed" && !f.verified_at,
    ),
    Verified: d.findings.filter((f) => f.state === "Fixed" && f.verified_at),
  };
  const rows = groups[filter];
  return (
    <div className="reports">
      <section className="panel targets">
        <h3>Finding review</h3>
        <p>
          Cached scores are separate from your team’s severity. Refresh needed
          includes incomplete data and provider checks older than 24 hours.
        </p>
        <div>
          {Object.entries(groups).map(([key, list]) => (
            <button
              key={key}
              aria-pressed={key === filter}
              className={key === filter ? "primary" : ""}
              onClick={() => set(key)}
            >
              {key} <strong>{list.length}</strong>
            </button>
          ))}
        </div>
      </section>
      <section className="panel targets">
        <div className="between">
          <h3>{filter}</h3>
          <button
            disabled={!rows.length}
            onClick={() =>
              download(
                "finding-review-" + date() + ".csv",
                csv(rows, [
                  "title",
                  "app",
                  "severity",
                  "state",
                  "cve_ref",
                  "cvss",
                  "score_version",
                  "kev_date",
                  "epss",
                  "epss_date",
                  "nvd_at",
                  "epss_at",
                  "verified_at",
                  "verified_by",
                ]),
              )
            }
          >
            Export CSV
          </button>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Finding",
                  "CVE",
                  "CVSS",
                  "KEV added",
                  "EPSS",
                  "Checked UTC",
                  "Verified",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((f) => (
                <tr key={f.vuln_id} onClick={() => edit("findings", f)}>
                  <td data-field="title">
                    <button className="link">{f.title}</button>
                    <br />
                    {f.app}
                  </td>
                  <td>{f.reference || "—"}</td>
                  <td>
                    {f.cvss ?? "—"} {f.score_version && "v" + f.score_version}
                  </td>
                  <td>{f.kev_date || "—"}</td>
                  <td>
                    {f.epss == null
                      ? "—"
                      : (100 * Number(f.epss)).toFixed(2) + "%"}
                    <br />
                    {f.epss_date}
                  </td>
                  <td data-field="title">
                    NVD · {f.nvd_at ?? "—"}
                    <br />
                    FIRST · {f.epss_at ?? "—"}
                  </td>
                  <td>
                    {f.verified_by ?? "—"}
                    <br />
                    {f.verified_at}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && <p>No matching findings.</p>}
        <p>
          Sources: NVD CVSS and CISA KEV via NVD, FIRST EPSS. A dash indicates
          no cached value. This product uses data from the NVD API but is not
          endorsed or certified by the NVD.
        </p>
      </section>
    </div>
  );
}
