import { review } from "./review.ts";
import { handoff } from "./handoff.ts";
import { configured, factor, login, manage } from "./mfa.ts";
import { importReport } from "./assessment.ts";
import { report } from "./report.ts";
import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { randomBytes } from "node:crypto";
import { parse } from "csv-parse/sync";
import { z } from "zod";
import { connect, digest, hash, rows, verify, write, type DB } from "./db.ts";
import {
  admin,
  archive,
  audit,
  canWork,
  changeUser,
  devices,
  existing,
  Fault,
  id,
  kind,
  newUser,
  save,
  tables,
  type Kind,
  type User,
} from "./models.ts";

const pool = connect();
const app = express();
const port = z.coerce
  .number()
  .int()
  .min(1)
  .max(65535)
  .parse(process.env.PORT ?? 3000);
const secure = process.env.SECURE_COOKIE === "1";
const origins = (
  process.env.APP_ORIGIN ||
  "http://localhost:" + port + ",http://127.0.0.1:" + port
)
  .split(",")
  .map((a) => new URL(a));
const cookie = "mshield_" + port;
const cookieOpts = {
  httpOnly: true,
  sameSite: "strict" as const,
  secure,
  path: "/",
};
const lifetime = 8 * 3600;
app.disable("x-powered-by");
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        "upgrade-insecure-requests": secure ? [] : null,
        "script-src": ["'self'"],
        "style-src": ["'self'", "'unsafe-inline'"],
        "frame-ancestors": ["'none'"],
      },
    },
    strictTransportSecurity: secure ? undefined : false,
  }),
);
app.use((req, res, next) => {
  if (!origins.some((o) => o.host === req.headers.host))
    throw new Fault(403, "Host not configured");
  if (req.method !== "GET" && req.method !== "HEAD") {
    if (
      !origins.some(
        (o) => o.origin === req.headers.origin && o.host === req.headers.host,
      ) ||
      req.get("X-MShield") !== "1" ||
      !req.is("application/json")
    )
      throw new Fault(403, "Request origin or format rejected");
  }
  next();
});
app.use("/api", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.use(
  ["/api/login", "/api/mfa", "/api/password"],
  rateLimit({
    limit: 15,
    windowMs: 60000,
    skipSuccessfulRequests: true,
    message: { error: "Try again in a minute" },
  }),
);
app.use(express.json({ limit: "2mb" }));
const token = (r: Request) =>
  digest(
    (r.headers.cookie || "")
      .split(";")
      .map((x) => x.trim())
      .find((x) => x.startsWith(cookie + "="))
      ?.slice(cookie.length + 1) ?? "",
  );
async function transaction<T>(fn: (c: DB) => Promise<T>) {
  const c = await pool.getConnection();
  try {
    await c.query("SET time_zone='+00:00', @mshield_actor=NULL");
    await c.beginTransaction();
    const result = await fn(c);
    await c.commit();
    return result;
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
}
app.get("/api/health", async (_req, res) => {
  await transaction(async (c) => {
    await rows(c, "SELECT id FROM settings");
    await rows(c, "SELECT handoff_to FROM incident LIMIT 0");
    await rows(c, "SELECT verified_at FROM vulnerability LIMIT 0");
    await rows(c, "SELECT cve FROM advisory_cache LIMIT 0");
  });
  res.json({ ok: true });
});
const dummy = await hash(randomBytes(32).toString("hex"));
app.post("/api/login", async (req, res) => {
  const { username, password, code } = login.parse(req.body);
  const sid = randomBytes(32).toString("hex");
  const challenge = await transaction(async (c) => {
    const [user] = await rows(
      c,
      "SELECT * FROM account WHERE username=? AND enabled=1 FOR UPDATE",
      [username],
    );
    if (!(await verify(password, user?.password_hash ?? dummy)) || !user)
      throw new Fault(401, "Invalid username or password");
    if (user.mfa_secret) {
      if (!code) return true;
      await factor(c, user, code);
    }
    await write(
      c,
      "DELETE FROM login_session WHERE expires<=NOW() OR token=?",
      [token(req)],
    );
    await write(
      c,
      "INSERT INTO login_session VALUES(?,?,DATE_ADD(NOW(), INTERVAL 8 HOUR))",
      [digest(sid), user.id],
    );
    await audit(c, user as User, "accounts", user.id, "Signed in", {});
  });
  if (challenge) {
    res.json({ mfaRequired: true });
    return;
  }
  res
    .cookie(cookie, sid, { ...cookieOpts, maxAge: lifetime * 1000 })
    .json({ ok: true });
});
const num = (s: unknown) => id.parse(Number(s));
const casePath = /^\/incidents\/(\d+)\/(notes|evidence)$/;
async function route(c: DB, u: User, req: Request, res: Response) {
  const path = req.path,
    method = req.method,
    b = req.body;
  if (path === "/logout" && method === "POST") {
    await write(c, "DELETE FROM login_session WHERE token=?", [token(req)]);
    res.clearCookie(cookie, cookieOpts);
    return { ok: true };
  }
  if (path === "/workspace" && method === "GET") {
    const data: Record<string, unknown> = {
      user: { ...u, mfaConfigured: configured },
      demo: !!(await rows(c, "SELECT demo FROM settings WHERE id=1"))[0].demo,
    };
    for (const [key, [table, pk]] of Object.entries(tables)) {
      data[key] = await rows(
        c,
        "SELECT * FROM " +
          table +
          " WHERE archived_at IS NULL ORDER BY " +
          pk +
          " DESC",
      );
    }
    data.advisories = await rows(
      c,
      "SELECT DISTINCT a.*, (a.nvd_at IS NULL OR a.epss_at IS NULL OR LEAST(a.nvd_at,a.epss_at)<UTC_TIMESTAMP()-INTERVAL 24 HOUR) AS refresh FROM advisory_cache a JOIN vulnerability v ON a.cve=UPPER(TRIM(v.cve_ref)) WHERE v.archived_at IS NULL",
    );
    data.links = await rows(c, "SELECT * FROM app_permission");
    if (u.role === "admin") {
      data.accounts = await rows(
        c,
        "SELECT id,username,role,analyst_id,enabled FROM account ORDER BY username",
      );
      data.activity = await rows(
        c,
        "SELECT * FROM activity ORDER BY id DESC LIMIT 500",
      );
    }
    return data;
  }
  const account = path.match(/^\/accounts(?:\/(\d+))?$/);
  if (account && method === "POST") {
    admin(u);
    const aid = account[1] ? num(account[1]) : null;
    const fields = aid ? changeUser.parse(b) : newUser.parse(b);
    if (fields.role === "analyst" && !fields.analyst_id)
      throw new Fault(422, "Link an analyst profile");
    if (fields.analyst_id) await existing(c, "analysts", fields.analyst_id);
    const role = fields.role,
      analyst = fields.analyst_id;
    if (aid && "enabled" in fields) {
      if (aid === u.id)
        throw new Fault(409, "Cannot change your own account here");
      const [old] = await rows(
        c,
        "SELECT role,enabled,analyst_id FROM account WHERE id=? FOR UPDATE",
        [aid],
      );
      if (!old) throw new Fault(404, "Unknown account");
      await write(
        c,
        "UPDATE account SET role=?,analyst_id=?,enabled=? WHERE id=?",
        [role, analyst, fields.enabled, aid],
      );
      if (fields.password)
        await write(c, "UPDATE account SET password_hash=? WHERE id=?", [
          await hash(fields.password),
          aid,
        ]);
      await write(c, "DELETE FROM login_session WHERE user_id=?", [aid]);
      await audit(c, u, "accounts", aid, "Updated", {
        before: old,
        role,
        analyst,
        enabled: fields.enabled,
        reset: !!fields.password,
      });
    } else if ("username" in fields) {
      const { insertId } = await write(
        c,
        "INSERT INTO account(username,role,analyst_id,password_hash) VALUES(?,?,?,?)",
        [fields.username, role, analyst, await hash(fields.password)],
      );
      await audit(c, u, "accounts", insertId, "Created", {
        username: fields.username,
        role,
        analyst,
      });
    }
    return { ok: true };
  }
  if (path === "/mfa" && method === "POST") {
    try {
      return await manage(c, u, token(req), b);
    } catch (e) {
      if (e instanceof Fault && e.status === 401)
        throw new Fault(422, e.message);
      throw e;
    }
  }
  if (path === "/password" && method === "POST") {
    const input = z
      .strictObject({
        current: z.string().max(128),
        password: z.string().min(14).max(128),
      })
      .parse(b);
    const [row] = await rows(
      c,
      "SELECT password_hash FROM account WHERE id=? FOR UPDATE",
      [u.id],
    );
    if (!(await verify(input.current, row.password_hash)))
      throw new Fault(422, "Check your current password");
    await write(c, "UPDATE account SET password_hash=? WHERE id=?", [
      await hash(input.password),
      u.id,
    ]);
    await write(c, "DELETE FROM login_session WHERE user_id=?", [u.id]);
    await audit(c, u, "accounts", u.id, "Changed password", {});
    return { ok: true };
  }
  if (path === "/assessments" && method === "POST")
    return importReport(c, u, b);
  if (path === "/reports/review" && method === "POST") return review(c, u, b);
  if (path === "/reports/executive.pdf" && method === "GET") {
    const file = await report(c);
    res.type("application/pdf").attachment("mshield-summary.pdf");
    return file;
  }
  if (path === "/import" && method === "POST") {
    admin(u);
    const input = z
      .strictObject({
        format: z.enum(["json", "csv"]),
        text: z.string().max(250000),
      })
      .parse(b);
    let records;
    try {
      records =
        input.format === "json"
          ? JSON.parse(input.text)
          : parse(input.text, {
              columns: true,
              skip_empty_lines: true,
              bom: true,
            });
    } catch {
      throw new Fault(422, "Invalid import format");
    }
    const parsed = z.array(devices).min(1).max(500).parse(records);
    for (const item of parsed) await save(c, u, "devices", null, item);
    return { count: parsed.length };
  }
  const transfer = path.match(/^\/incidents\/(\d+)\/handoff$/);
  if (transfer && method === "POST") return handoff(c, u, num(transfer[1]), b);
  const detail = path.match(/^\/incidents\/(\d+)$/);
  if (detail && method === "GET") {
    const n = num(detail[1]);
    const incident = await existing(c, "incidents", n);
    return {
      history: await rows(
        c,
        "SELECT * FROM incident_history WHERE incident_id=? ORDER BY history_id DESC",
        [n],
      ),
      notes: await rows(
        c,
        "SELECT * FROM case_note WHERE incident_id=? ORDER BY id DESC",
        [n],
      ),
      files:
        u.role !== "admin" &&
        !(
          u.role === "analyst" &&
          u.analyst_id &&
          u.analyst_id === incident.assigned_analyst_id
        )
          ? []
          : await rows(
              c,
              "SELECT id,filename,author,digest,created_at FROM evidence WHERE incident_id=? ORDER BY id DESC",
              [n],
            ),
    };
  }
  const attachment = path.match(/^\/evidence\/(\d+)$/);
  if (attachment && method === "GET") {
    if (u.role === "viewer")
      throw new Fault(403, "Evidence requires analyst access");
    const [file] = await rows(
      c,
      "SELECT e.content FROM evidence e JOIN incident i ON i.incident_id=e.incident_id WHERE e.id=? AND i.archived_at IS NULL AND (?=1 OR i.assigned_analyst_id=?)",
      [num(attachment[1]), u.role === "admin" ? 1 : 0, u.analyst_id],
    );
    if (!file) throw new Fault(404, "Evidence unavailable");
    await audit(
      c,
      u,
      "evidence",
      num(attachment[1]),
      "Downloaded evidence",
      {},
    );
    res
      .set(
        "Content-Disposition",
        'attachment; filename="evidence-' + num(attachment[1]) + '.bin"',
      )
      .type("application/octet-stream");
    return file.content;
  }
  const action = path.match(casePath);
  if (action && method === "POST") {
    const n = num(action[1]);
    const incident = await existing(c, "incidents", n);
    canWork(u, incident.assigned_analyst_id);
    if (action[2] === "notes") {
      const note = z.string().trim().min(1).max(4000).parse(b?.body);
      const result = await write(
        c,
        "INSERT INTO case_note(incident_id,author,body) VALUES(?,?,?)",
        [n, u.username, note],
      );
      await audit(c, u, "incidents", n, "Added note", {
        note: result.insertId,
      });
    } else {
      const input = z
        .strictObject({
          filename: z.string().min(1).max(120),
          data: z.base64().min(4),
        })
        .parse(b);
      const file = Buffer.from(input.data, "base64");
      if (file.length > 1048576)
        throw new Fault(413, "Maximum file size is 1 MiB");
      await write(
        c,
        "INSERT INTO evidence(incident_id,author,filename,content,digest) VALUES(?,?,?,?,?)",
        [n, u.username, input.filename, file, digest(file)],
      );
      await audit(c, u, "incidents", n, "Attached evidence", {
        filename: input.filename,
        digest: digest(file),
      });
    }
    return { ok: true };
  }
  const item = path.match(/^\/(\w+)(?:\/(\d+))?$/);
  if (item) {
    const k = kind(item[1]),
      n = item[2] ? num(item[2]) : null;
    if ((method === "POST" && !n) || (method === "PUT" && n))
      return { id: await save(c, u, k, n, b) };
    if (method === "DELETE" && n) {
      await archive(c, u, k, n);
      return { ok: true };
    }
  }
  throw new Fault(404, "Unknown operation");
}
app.use("/api", async (req, res) => {
  const result = await transaction(async (c) => {
    const [u] = await rows(
      c,
      "SELECT a.id,a.username,a.role,a.analyst_id,(a.mfa_secret IS NOT NULL) AS mfa,JSON_LENGTH(a.recovery_hashes) AS remaining FROM login_session s JOIN account a ON a.id=s.user_id WHERE s.token=? AND s.expires>NOW() AND a.enabled=1 FOR SHARE",
      [token(req)],
    );
    if (!u) throw new Fault(401, "Please sign in");
    await write(c, "SET @mshield_actor=?", [u.username]);
    return route(c, u as User, req, res);
  });
  res.send(result);
});
app.use(express.static("dist"));
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof Fault)
    return res.status(err.status).json({ error: err.message });
  if (err instanceof z.ZodError)
    return res.status(422).json({
      error:
        "Check " + err.issues[0].path.join(".") + " — " + err.issues[0].message,
    });
  if (err.code === "ER_DUP_ENTRY")
    return res.status(409).json({ error: "A matching record already exists" });
  if (err.code === "ER_LOCK_DEADLOCK")
    return res
      .status(409)
      .json({ error: "Concurrent change. Retry the operation." });
  if (err.status === 413 || err.status === 400)
    return res
      .status(err.status)
      .json({ error: "Invalid request body or size" });
  console.error("Request failed", err.code ?? err.name);
  res.status(500).json({ error: "Unable to complete request" });
});
const server = app.listen(port, process.env.BIND_HOST ?? "127.0.0.1", () =>
  console.log("M-SHIELD listening on port", port),
);
server.on("error", (e) => {
  console.error(
    "Unable to start:",
    (e as NodeJS.ErrnoException).code,
    "Choose a free PORT.",
  );
  process.exitCode = 1;
});
for (const sig of ["SIGINT", "SIGTERM"])
  process.on(sig, () => server.close(() => void pool.end()));
