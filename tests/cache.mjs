// Execute via stdin inside the disposable app container. No network access.
import assert from "node:assert/strict";
import { connect, rows, write } from "./backend/db.ts";
const id = "CVE-2099-0001";
const pool = connect();
const c = await pool.getConnection();
try {
  assert.equal(
    (await rows(c, "SELECT demo FROM settings WHERE id=1"))[0].demo,
    1,
  );
  const mock = async (url) => {
    const endpoint = new URL(url);
    if (endpoint.hostname === "api.first.org")
      return Response.json({
        data: [{ cve: id, epss: "0.025", date: "2026-01-01" }],
      });
    if (endpoint.hostname === "services.nvd.nist.gov")
      return Response.json({
        vulnerabilities: [
          {
            cve: {
              id,
              metrics: {
                cvssMetricV31: [
                  {
                    type: "Primary",
                    cvssData: { baseScore: 5.2, version: "3.1" },
                  },
                ],
              },
            },
          },
        ],
      });
    throw Error("Unexpected destination");
  };
  await write(c, "UPDATE advisory_cache SET nvd_at=NULL WHERE cve=?", [id]);
  globalThis.fetch = mock;
  process.argv[2] = "--fetch";
  await import("./backend/refresh.ts?populate");
  const [row] = await rows(c, "SELECT * FROM advisory_cache WHERE cve=?", [id]);
  assert.equal(Number(row.cvss), 5.2);
  assert.equal(Number(row.epss), 0.025);
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return Response.error();
  };
  await import("./backend/refresh.ts?reuse");
  assert.equal(calls, 0);
  await write(
    c,
    "UPDATE advisory_cache SET epss_at=UTC_TIMESTAMP()-INTERVAL 2 DAY WHERE cve=?",
    [id],
  );
  await import("./backend/refresh.ts?outage");
  assert.equal(calls, 2);
  assert.equal(process.exitCode, 1);
  process.exitCode = 0;
  const [preserved] = await rows(
    c,
    "SELECT cvss,epss FROM advisory_cache WHERE cve=?",
    [id],
  );
  assert.equal(preserved.epss, row.epss);
  assert.equal(preserved.cvss, row.cvss);
  console.log(
    "Verified offline cache reuse and preservation after simulated provider failure",
  );
} finally {
  c.release();
  await pool.end();
}
