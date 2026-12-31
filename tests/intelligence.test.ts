import test from "node:test";
import assert from "node:assert/strict";
import {
  reference,
  lookup,
  parseNvd,
  parseEpss,
} from "../backend/intelligence.ts";
const id = "CVE-2099-0001",
  allow = new Set([id]);
test("restrict provider responses to the requested references", async () => {
  assert.equal(reference(" cve-2099-0001 "), id);
  assert.equal(reference("anything else"), null);
  await assert.rejects(lookup("nvd", ["unrelated"]), /Invalid/);
  const sample = {
    vulnerabilities: [
      {
        cve: {
          id,
          metrics: {
            cvssMetricV31: [
              { type: "Primary", cvssData: { baseScore: 6, version: "3.1" } },
            ],
          },
          cisaExploitAdd: "2026-05-01",
        },
      },
      { cve: { id: "other" } },
    ],
  };
  const data = await lookup("nvd", [id], async (url) => {
    assert.equal(
      String(url),
      "https://services.nvd.nist.gov/rest/json/cves/2.0?cveIds=" + id,
    );
    return Response.json(sample);
  });
  assert.deepEqual(parseNvd(data, allow), [
    { id, cvss: 6, version: "3.1", kev: "2026-05-01" },
  ]);
  assert.equal(
    parseEpss(
      { data: [{ cve: id, epss: "0.00", date: "2026-05-01" }] },
      allow,
    )[0].epss,
    0,
  );
  assert.throws(() =>
    parseEpss({ data: [{ cve: id, epss: "1.5", date: "2026-05-01" }] }, allow),
  );
});
