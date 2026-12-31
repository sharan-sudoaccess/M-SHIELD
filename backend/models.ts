import { z } from "zod";
import { rows, write, type DB } from "./db.ts";
export class Fault extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
export const id = z.int().positive().max(2147483647);
const text = (n: number) => z.string().trim().min(1).max(n);
const day = z.iso.date().refine((s) => s >= "1000-01-01");
const status = z.enum(["Open", "Investigating", "Resolved", "Closed"]);
export const role = z.enum(["viewer", "analyst", "admin"]);
export const credentials = z.strictObject({
  username: text(48).regex(/^[A-Za-z0-9_.-]+$/),
  password: z.string().min(1).max(128),
});
export const newUser = credentials.extend({
  password: z.string().min(14).max(128),
  role,
  analyst_id: id.nullable(),
});
export const changeUser = z.strictObject({
  enabled: z.boolean(),
  role,
  analyst_id: id.nullable(),
  password: z.string().min(14).max(128).optional(),
});
export const devices = z.strictObject({
  name: text(100),
  os_type: z.enum(["Android", "iOS"]),
  os_version: text(20),
  owner_name: text(100),
  department: z.string().trim().max(80).default(""),
  status: z.enum(["Active", "Quarantined", "Retired"]),
});
export const fields = {
  devices,
  apps: z.strictObject({
    device_id: id,
    app_name: text(100),
    publisher: text(100),
    version: text(30),
    install_date: day,
    permissions: z
      .array(id)
      .max(300)
      .refine((a) => new Set(a).size === a.length),
  }),
  permissions: z.strictObject({
    name: text(60),
    risk_level: z.enum(["Low", "Medium", "High"]),
  }),
  analysts: z.strictObject({
    name: text(100),
    email: z.email().max(150),
    role: text(50),
  }),
  findings: z.strictObject({
    app_id: id,
    title: text(150),
    severity: z.enum(["Critical", "High", "Medium", "Low"]),
    description: z.string().max(4000),
    cve_ref: z.string().trim().max(30).nullable(),
    discovered_date: day,
    remediation: z.string().max(2000),
    verify_fix: z.boolean().optional(),
    state: z.enum(["Open", "In progress", "Fixed", "Accepted"]),
  }),
  incidents: z.strictObject({
    vuln_id: id,
    title: text(150),
    assigned_analyst_id: id.nullable(),
    status,
    priority: z.enum(["High", "Medium", "Low"]),
    due_date: day.nullable(),
    resolution: z.string().max(2000),
    duplicate_of: id.nullable(),
    revision: id.optional(),
  }),
};
export type Kind = keyof typeof fields;
export const tables: Record<Kind, [string, string]> = {
  devices: ["device", "device_id"],
  apps: ["application", "app_id"],
  permissions: ["permission", "permission_id"],
  analysts: ["analyst", "analyst_id"],
  findings: ["vulnerability", "vuln_id"],
  incidents: ["incident", "incident_id"],
};
export const kind = (s: string) => {
  if (!Object.hasOwn(tables, s)) throw new Fault(404, "Unknown collection");
  return s as Kind;
};
export type User = {
  id: number;
  username: string;
  role: string;
  analyst_id: number | null;
};
export function admin(u: User) {
  if (u.role !== "admin") throw new Fault(403, "Administrator access required");
}
export function canWork(u: User, assignee: number | null) {
  if (
    u.role !== "admin" &&
    !(u.role === "analyst" && u.analyst_id && u.analyst_id === assignee)
  )
    throw new Fault(
      403,
      "Only the assigned analyst or an administrator can update this incident",
    );
}
export async function audit(
  c: DB,
  u: User,
  entity: string,
  key: number,
  action: string,
  details: object,
) {
  await write(
    c,
    "INSERT INTO activity(actor,entity,record_id,action,details) VALUES(?,?,?,?,?)",
    [u.username, entity, key, action, JSON.stringify(details)],
  );
}
export async function existing(c: DB, k: Kind, n: number) {
  const [t, pk] = tables[k];
  const [row] = await rows(
    c,
    "SELECT * FROM " +
      t +
      " WHERE " +
      pk +
      "=? AND archived_at IS NULL FOR UPDATE",
    [n],
  );
  if (!row) throw new Fault(404, "Record not found or archived");
  return row;
}
export async function save(
  c: DB,
  u: User,
  k: Kind,
  n: number | null,
  raw: unknown,
) {
  if (k !== "incidents") admin(u);
  if (u.role === "viewer") throw new Fault(403, "Read-only access");
  const data: Record<string, any> = fields[k].parse(raw);
  const old = n ? await existing(c, k, n) : null;
  const [t, pk] = tables[k];
  const permissions = data.permissions;
  delete data.permissions;
  if (k === "apps") {
    await existing(c, "devices", data.device_id);
    for (const pid of permissions) await existing(c, "permissions", pid);
  }
  if (k === "findings") {
    await existing(c, "apps", data.app_id);
    const verify = data.verify_fix;
    delete data.verify_fix;
    if (
      verify &&
      (!old ||
        old.state !== "Fixed" ||
        data.state !== "Fixed" ||
        !data.remediation.trim() ||
        Object.keys(data).some((key) => data[key] !== old[key]))
    )
      throw new Fault(
        422,
        "Save a fixed finding with remediation details before verifying it.",
      );
    if (
      verify ||
      (old && Object.keys(data).some((key) => data[key] !== old[key]))
    ) {
      data.verified_by = verify ? u.username : null;
      data.verified_at = verify
        ? new Date().toISOString().slice(0, 19).replace("T", " ")
        : null;
    }
  }
  if (k === "incidents") {
    if (old) {
      canWork(u, old.assigned_analyst_id);
      if (data.revision !== old.revision)
        throw new Fault(409, "Incident changed. Reload before saving.");
      if (
        u.role !== "admin" &&
        (data.assigned_analyst_id !== old.assigned_analyst_id ||
          data.vuln_id !== old.vuln_id)
      )
        throw new Fault(403, "Only administrators can reassign cases");
      if (
        old.handoff_to &&
        (data.assigned_analyst_id !== old.assigned_analyst_id ||
          data.vuln_id !== old.vuln_id ||
          !["Open", "Investigating"].includes(data.status))
      )
        throw new Fault(
          409,
          "Cancel or approve the pending handoff before changing ownership, finding or resolution.",
        );
      data.revision = old.revision + 1;
    } else {
      data.revision = 1;
      if (u.role === "analyst" && data.assigned_analyst_id !== u.analyst_id)
        throw new Fault(403, "Assign the new case to yourself");
      if (data.status !== "Open")
        throw new Fault(422, "New incidents must start open");
    }
    if (["Resolved", "Closed"].includes(data.status) && !data.resolution.trim())
      throw new Fault(422, "Add a resolution summary first");
    if (data.duplicate_of) {
      if (data.duplicate_of === n)
        throw new Fault(422, "Choose another incident");
      const canonical = await existing(c, "incidents", data.duplicate_of);
      if (
        canonical.duplicate_of ||
        (n &&
          (
            await rows(
              c,
              "SELECT 1 FROM incident WHERE duplicate_of=? LIMIT 1",
              [n],
            )
          ).length)
      )
        throw new Fault(
          422,
          "Select an original incident without a duplicate chain",
        );
    }
    await existing(c, "findings", data.vuln_id);
    if (data.assigned_analyst_id)
      await existing(c, "analysts", data.assigned_analyst_id);
  }
  // Only strict schema keys can reach the identifier list.
  const keys = Object.keys(data);
  if (n)
    await write(
      c,
      "UPDATE " +
        t +
        " SET " +
        keys.map((a) => a + "=?").join(",") +
        " WHERE " +
        pk +
        "=?",
      [...Object.values(data), n],
    );
  else
    n = (
      await write(
        c,
        "INSERT INTO " +
          t +
          " (" +
          keys.join(",") +
          ") VALUES (" +
          keys.map(() => "?").join(",") +
          ")",
        Object.values(data),
      )
    ).insertId;
  if (permissions) {
    const previous = await rows(
      c,
      "SELECT permission_id FROM app_permission WHERE app_id=?",
      [n],
    );
    if (old) old.permissions = previous.map((x) => x.permission_id);
    await write(c, "DELETE FROM app_permission WHERE app_id=?", [n]);
    for (const pid of permissions)
      await write(
        c,
        "INSERT INTO app_permission(app_id,permission_id) VALUES(?,?)",
        [n, pid],
      );
    data.permissions = permissions;
  }
  await audit(c, u, k, n, old ? "Updated" : "Created", {
    before: old,
    after: data,
  });
  return n;
}
const references: Record<Kind, string[]> = {
  devices: ["application.device_id"],
  apps: ["vulnerability.app_id"],
  findings: ["incident.vuln_id"],
  analysts: [
    "incident.handoff_to",
    "incident.assigned_analyst_id",
    "account.analyst_id",
  ],
  permissions: ["app_permission.permission_id"],
  incidents: ["incident.duplicate_of"],
};
export async function archive(c: DB, u: User, k: Kind, n: number) {
  admin(u);
  const old = await existing(c, k, n);
  for (const ref of references[k]) {
    const [table, key] = ref.split(".");
    const filter = ["account", "app_permission"].includes(table)
      ? ""
      : " AND archived_at IS NULL";
    if (
      (
        await rows(
          c,
          "SELECT 1 FROM " +
            table +
            " WHERE " +
            key +
            "=?" +
            filter +
            " LIMIT 1",
          [n],
        )
      ).length
    )
      throw new Fault(409, "Unlink or archive related records first");
  }
  if (k === "apps")
    await write(c, "DELETE FROM app_permission WHERE app_id=?", [n]);
  const [t, pk] = tables[k];
  await write(c, "UPDATE " + t + " SET archived_at=NOW() WHERE " + pk + "=?", [
    n,
  ]);
  await audit(c, u, k, n, "Archived", { before: old });
}
