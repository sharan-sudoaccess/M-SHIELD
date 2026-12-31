import { setTimeout as pause } from "node:timers/promises";
import { connect, rows, write } from "./db.ts";
import { lookup, reference, parseNvd, parseEpss } from "./intelligence.ts";
const pool = connect();
const c = await pool.getConnection();
try {
  if (!(await rows(c, "SELECT GET_LOCK('mshield:refresh',0) AS ok"))[0].ok)
    throw Error("Refresh already running");
  const refs = await rows(
    c,
    "SELECT DISTINCT UPPER(TRIM(v.cve_ref)) AS id FROM vulnerability v LEFT JOIN advisory_cache a ON a.cve=UPPER(TRIM(v.cve_ref)) WHERE v.archived_at IS NULL AND v.cve_ref IS NOT NULL AND (a.nvd_at IS NULL OR a.epss_at IS NULL OR LEAST(a.nvd_at,a.epss_at)<UTC_TIMESTAMP()-INTERVAL 24 HOUR)",
  );
  const ids = refs
    .map((x) => reference(x.id))
    .filter((id): id is string => !!id);
  console.log("References eligible for refresh:", ids.length);
  if (process.argv[2] === "--fetch") {
    const disabled = new Set<string>();
    for (let i = 0; i < ids.length && disabled.size < 2; i += 25) {
      if (i) await pause(6500);
      const batch = ids.slice(i, i + 25),
        allowed = new Set(batch);
      for (const provider of ["nvd", "epss"] as const) {
        if (disabled.has(provider)) continue;
        try {
          const data = await lookup(provider, batch);
          await c.beginTransaction();
          let count = 0;
          if (provider === "nvd") {
            for (const row of parseNvd(data, allowed)) {
              await write(
                c,
                "INSERT INTO advisory_cache(cve,cvss,score_version,kev_date,nvd_at) VALUES (?,?,?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE cvss=?,score_version=?,kev_date=?,nvd_at=UTC_TIMESTAMP()",
                [
                  row.id,
                  row.cvss,
                  row.version,
                  row.kev,
                  row.cvss,
                  row.version,
                  row.kev,
                ],
              );
              count++;
            }
          } else {
            for (const row of parseEpss(data, allowed)) {
              await write(
                c,
                "INSERT INTO advisory_cache(cve,epss,epss_date,epss_at) VALUES (?,?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE epss=?,epss_date=?,epss_at=UTC_TIMESTAMP()",
                [row.cve, row.epss, row.date, row.epss, row.date],
              );
              count++;
            }
          }
          await c.commit();
          console.log(provider, "updated", count, "of", batch.length);
        } catch {
          await c.rollback();
          disabled.add(provider);
          process.exitCode = 1;
          console.error(provider, "refresh failed. Preserved cached data.");
        }
      }
    }
  }
} finally {
  c.destroy();
  await pool.end();
}
