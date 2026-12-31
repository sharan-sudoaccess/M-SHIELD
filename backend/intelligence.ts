import { z } from "zod";
export function reference(value: unknown) {
  const id = String(value ?? "")
    .trim()
    .toUpperCase();
  return /^CVE-\d{4}-\d{4,21}$/.test(id) ? id : null;
}
const metric = z.object({
  type: z.string().optional(),
  cvssData: z.object({
    version: z.string().max(8),
    baseScore: z.number().min(0).max(10),
  }),
});
const nvd = z.object({
  vulnerabilities: z.array(
    z.object({
      cve: z.object({
        id: z.string(),
        vulnStatus: z.string().optional(),
        cisaExploitAdd: z.iso.date().optional(),
        metrics: z.record(z.string(), z.unknown()).optional(),
      }),
    }),
  ),
});
export function parseNvd(data: unknown, requested: Set<string>) {
  return nvd.parse(data).vulnerabilities.flatMap(({ cve }) => {
    if (!requested.has(cve.id)) return [];
    let score;
    if (cve.vulnStatus !== "Rejected")
      for (const name of [
        "cvssMetricV40",
        "cvssMetricV31",
        "cvssMetricV30",
        "cvssMetricV2",
      ]) {
        const group = z.array(metric).parse(cve.metrics?.[name] ?? []);
        if (group.length) {
          score = (group.find((x) => x.type === "Primary") ?? group[0])
            .cvssData;
          break;
        }
      }
    return [
      {
        id: cve.id,
        cvss: score?.baseScore ?? null,
        version: score?.version ?? null,
        kev:
          cve.vulnStatus === "Rejected" ? null : (cve.cisaExploitAdd ?? null),
      },
    ];
  });
}
export function parseEpss(data: unknown, requested: Set<string>) {
  return z
    .object({
      data: z.array(
        z.object({
          cve: z.string(),
          date: z.iso.date(),
          epss: z
            .string()
            .regex(/^\d+(\.\d+)?$/)
            .transform(Number)
            .pipe(z.number().min(0).max(1)),
        }),
      ),
    })
    .parse(data)
    .data.filter((x) => requested.has(x.cve));
}
export async function lookup(
  source: "nvd" | "epss",
  ids: string[],
  request = fetch,
) {
  if (!ids.length || ids.length > 25 || ids.some((id) => reference(id) !== id))
    throw Error("Invalid reference batch");
  const endpoint =
    source === "nvd"
      ? "https://services.nvd.nist.gov/rest/json/cves/2.0?cveIds="
      : "https://api.first.org/data/v1/epss?cve=";
  const response = await request(endpoint + ids.join(","), {
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw Error("Provider HTTP " + response.status);
  return response.json();
}
