import { sla } from "../../backend/sla.ts";
export type Row = Record<string, any>;
export type Data = Record<string, Row[]> & { user: Row; demo: boolean };
export const date = () => new Date().toISOString().slice(0, 10);
export const statuses = ["Open", "Investigating", "Resolved", "Closed"];
export const levels = ["Critical", "High", "Medium", "Low"];
export const active = (r: Row) => statuses.slice(0, 2).includes(r.status);
export const late = (r: Row) => active(r) && r.due_date && r.due_date < date();
export const index = (rows: Row[], key: string) =>
  new Map(rows.map((r) => [r[key], r]));
export function enrich(d: Data): Data {
  const devices = index(d.devices, "device_id"),
    perms = index(d.permissions, "permission_id"),
    people = index(d.analysts, "analyst_id");
  const apps = d.apps.map((a) => {
    const ids = d.links
      .filter((x) => x.app_id === a.app_id)
      .map((x) => x.permission_id);
    const findings = d.findings.filter(
      (x) => x.app_id === a.app_id && !["Fixed", "Accepted"].includes(x.state),
    );
    const score =
      ids.reduce(
        (s, n) =>
          s + 3 - ["High", "Medium", "Low"].indexOf(perms.get(n)?.risk_level),
        0,
      ) +
      findings.reduce(
        (s, x) => s + [10, 6, 3, 1][levels.indexOf(x.severity)],
        0,
      );
    return {
      ...a,
      permissions: ids,
      device: devices.get(a.device_id)?.name,
      score,
      risk: score >= 25 ? "Severe" : score >= 12 ? "Elevated" : "Normal",
    };
  });
  const byApp = index(apps, "app_id");
  const cache = index(d.advisories, "cve");
  const findings = d.findings.map((v) => ({
    ...v,
    reference: /^CVE-\d{4}-\d{4,21}$/i.test(v.cve_ref?.trim())
      ? v.cve_ref.trim().toUpperCase()
      : null,
    refresh: true,
    ...cache.get(v.cve_ref?.trim().toUpperCase()),
    app: byApp.get(v.app_id)?.app_name,
    device: byApp.get(v.app_id)?.device,
  }));
  const byFinding = index(findings, "vuln_id");
  const incidents: Row[] = d.incidents.map((r) => ({
    ...r,
    sla: sla(r, date()),
    severity: byFinding.get(r.vuln_id)?.severity,
    app: byFinding.get(r.vuln_id)?.app,
    device: byFinding.get(r.vuln_id)?.device,
    analyst: people.get(r.assigned_analyst_id)?.name ?? "Unassigned",
  }));
  const analysts = d.analysts.map((p) => ({
    ...p,
    workload: incidents.filter(
      (r) => r.assigned_analyst_id === p.analyst_id && active(r),
    ).length,
  }));
  return Object.assign(d, { apps, analysts, incidents, findings });
}
type Field = [string, string, (string | string[])?, number?];
export const fields: Record<string, Field[]> = {
  devices: [
    ["name", "Device name", "text", 100],
    ["os_type", "Platform", ["Android", "iOS"]],
    ["os_version", "OS version", "text", 20],
    ["owner_name", "Owner", "text", 100],
    ["department", "Department", "text", 80],
    ["status", "Status", ["Active", "Quarantined", "Retired"]],
  ],
  apps: [
    ["app_name", "Application name", "text", 100],
    ["version", "Version", "text", 30],
    ["publisher", "Publisher", "text", 100],
    ["device_id", "Installed on", "devices"],
    ["install_date", "Installed", "date"],
    ["permissions", "Requested permissions", "permissions"],
  ],
  permissions: [
    ["name", "Permission", "text", 60],
    ["risk_level", "Risk", ["Low", "Medium", "High"]],
  ],
  analysts: [
    ["name", "Full name", "text", 100],
    ["email", "Email", "email", 150],
    ["role", "Job title", "text", 50],
  ],
  findings: [
    ["title", "Finding", "text", 150],
    ["app_id", "Application", "apps"],
    ["severity", "Severity", levels],
    [
      "state",
      "Remediation status",
      ["Open", "In progress", "Fixed", "Accepted"],
    ],
    ["discovered_date", "Discovered", "date"],
    ["cve_ref", "Reference", "text", 30],
    ["description", "Description", "textarea", 4000],
    ["remediation", "Remediation", "textarea", 2000],
  ],
  incidents: [
    ["title", "Title", "text", 150],
    ["vuln_id", "Finding", "findings"],
    ["assigned_analyst_id", "Assigned analyst", "analysts"],
    ["priority", "Priority", ["Medium", "High", "Low"]],
    ["status", "Status", statuses],
    ["due_date", "Due date", "date"],
    ["duplicate_of", "Duplicate of", "incidents"],
    ["resolution", "Resolution summary", "textarea", 2000],
  ],
  accounts: [
    ["username", "Username", "text", 48],
    ["role", "Access", ["viewer", "analyst", "admin"]],
    ["analyst_id", "Analyst profile", "analysts"],
    ["password", "Password (14+ characters)", "password", 128],
    ["enabled", "Active", "checkbox"],
  ],
  password: [
    ["current", "Current password", "password", 128],
    ["password", "New password (14+ characters)", "password", 128],
  ],
};
export const types: Record<string, [string, string, string, string, string[]]> =
  {
    devices: [
      "Devices",
      "device",
      "device_id",
      "name",
      ["name", "os_type", "os_version", "owner_name", "department", "status"],
    ],
    apps: [
      "Applications",
      "application",
      "app_id",
      "app_name",
      [
        "app_name",
        "version",
        "publisher",
        "device",
        "permissions",
        "risk",
        "score",
      ],
    ],
    permissions: [
      "Permissions",
      "permission",
      "permission_id",
      "name",
      ["name", "risk_level"],
    ],
    analysts: [
      "Analysts",
      "analyst",
      "analyst_id",
      "name",
      ["name", "email", "role", "workload"],
    ],
    findings: [
      "Findings",
      "finding",
      "vuln_id",
      "title",
      ["title", "app", "device", "severity", "state", "discovered_date"],
    ],
    incidents: [
      "Incidents",
      "incident",
      "incident_id",
      "title",
      [
        "incident_id",
        "title",
        "severity",
        "status",
        "analyst",
        "due_date",
        "sla",
      ],
    ],
    accounts: [
      "Users",
      "user",
      "id",
      "username",
      ["username", "role", "enabled"],
    ],
    activity: [
      "Audit log",
      "event",
      "id",
      "action",
      ["created_at", "actor", "action", "entity", "record_id"],
    ],
  };
export const nullable = [
  "due_date",
  "cve_ref",
  "analyst_id",
  "assigned_analyst_id",
  "duplicate_of",
];
export function formatDate(s: string) {
  return new Date(s.slice(0, 10) + "T12:00:00Z").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}
export function download(name: string, text: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function csv(rows: Row[], keys: string[]) {
  const cell = (v: any) => {
    const s = String(v ?? "");
    return (
      '"' +
      (/^[\s]*[=+@-]|^[\t\r\n]/.test(s) ? "'" : "") +
      s.replaceAll('"', '""') +
      '"'
    );
  };
  return [
    keys.join(","),
    ...rows.map((r) => keys.map((k) => cell(r[k])).join(",")),
  ].join("\r\n");
}
export async function api(
  path: string,
  body?: any,
  method = body ? "POST" : "GET",
) {
  const res = await fetch("/api/" + path, {
    headers: { "Content-Type": "application/json", "X-MShield": "1" },
    method,
    body: body && JSON.stringify(body),
  });
  if (!res.ok) {
    if (res.status === 401 && path !== "login")
      window.dispatchEvent(new Event("expired"));
    const error = await res.json().catch(() => ({}));
    throw Error(error.error || "Request failed. Try again.");
  }
  return res.json();
}
