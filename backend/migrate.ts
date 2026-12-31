import { readFileSync, readdirSync } from "node:fs";
import {
  connect,
  database,
  digest,
  hash,
  required,
  rows,
  write,
} from "./db.ts";
const pool = connect(true);
const c = await pool.getConnection();
const pw = required("DB_PASSWORD");
if (!/^[a-f0-9]{48,64}$/.test(pw))
  throw Error("Use a generated hex DB_PASSWORD (48–64 characters)");
try {
  if (
    !(await rows(c, "SELECT GET_LOCK(?,10) AS ok", [database + ":migrate"]))[0]
      .ok
  )
    throw Error("Migration locked");
  await c.query("SET time_zone='+00:00'");
  await c.query(
    "CREATE TABLE IF NOT EXISTS migration (name VARCHAR(90) PRIMARY KEY, checksum CHAR(64) NOT NULL, applied_at DATETIME DEFAULT CURRENT_TIMESTAMP)",
  );
  const dir = "database/migrations/";
  const files = readdirSync(dir)
    .filter((x) => x.endsWith(".sql"))
    .sort();
  const applied = await rows(c, "SELECT name,checksum FROM migration");
  if (applied.some((r) => !files.includes(r.name)))
    throw Error("Database is newer than this application");
  for (const file of files) {
    const sql = readFileSync(dir + file, "utf8");
    const old = applied.find((r) => r.name === file);
    if (old) {
      if (old.checksum !== digest(sql))
        throw Error("Modified migration " + file);
      continue;
    }
    let adopt = false;
    if (file.startsWith("001")) {
      const existing = await rows(
        c,
        "SELECT TABLE_NAME AS n FROM information_schema.tables WHERE table_schema=? AND TABLE_TYPE='BASE TABLE' AND table_name <> 'migration'",
        [database],
      );
      if (existing.length) {
        const expected = [
          "device",
          "analyst",
          "app_permission",
          "permission",
          "application",
          "vulnerability",
          "incident",
          "incident_history",
        ];
        if (
          process.env.ADOPT_LEGACY !== "yes" ||
          existing.length !== 8 ||
          !expected.every((n) => existing.some((r) => r.n === n))
        )
          throw Error(
            "Existing schema. Review the legacy upgrade guide before migration.",
          );
        adopt = true;
      }
    }
    // MySQL DDL commits implicitly. Record only a fully applied file.
    if (!adopt)
      for (const stmt of sql
        .split(sql.includes("-- boundary") ? /^-- boundary$/m : /;\s*(?:\n|$)/)
        .map((x) => x.trim())
        .filter(Boolean))
        await c.query(stmt);
    await write(c, "INSERT INTO migration(name,checksum) VALUES (?,?)", [
      file,
      digest(sql),
    ]);
    console.log(adopt ? "Adopted" : "Applied", file);
  }
  if (!(await rows(c, "SELECT id FROM account LIMIT 1")).length) {
    const password = required("ADMIN_PASSWORD");
    if (password.length < 14 || password.length > 128)
      throw Error("Use a 14–128 character admin password");
    await write(
      c,
      "INSERT INTO account(username,password_hash,role) VALUES ('admin',?,'admin')",
      [await hash(password)],
    );
  }
  if (
    process.env.DEMO === "1" &&
    !(await rows(c, "SELECT demo FROM settings WHERE id=1"))[0].demo
  ) {
    for (const table of ["device", "analyst", "permission", "activity"])
      if ((await rows(c, "SELECT 1 FROM " + table + " LIMIT 1")).length)
        throw Error("Demo requires an empty inventory");
    await c.beginTransaction();
    await c.query("SET @mshield_actor='demo', @mshield_seed=1");
    const seed = readFileSync("database/seeds/demo.sql", "utf8");
    for (const stmt of seed
      .split(/;\s*(?:\n|$)/)
      .map((s) => s.trim())
      .filter(Boolean))
      await c.query(stmt);
    await c.query("UPDATE settings SET demo=1 WHERE id=1");
    await c.commit();
  }
  // Provision the runtime identity separately. Password is constrained to hex above.
  await c.query(
    "CREATE USER IF NOT EXISTS 'mshield_app'@'%' IDENTIFIED BY '" + pw + "'",
  );
  for (const t of [
    "device",
    "application",
    "permission",
    "analyst",
    "vulnerability",
    "incident",
    "account",
    "app_permission",
    "case_note",
    "advisory_cache",
    "activity",
    "evidence",
    "settings",
    "login_session",
    "incident_history",
  ]) {
    const grants = ["settings", "incident_history"].includes(t)
      ? "SELECT"
      : ["activity", "evidence", "case_note"].includes(t)
        ? "SELECT,INSERT"
        : ["app_permission", "login_session"].includes(t)
          ? "SELECT,INSERT,DELETE"
          : "SELECT,INSERT,UPDATE";
    await c.query(
      "GRANT " + grants + " ON " + database + "." + t + " TO 'mshield_app'@'%'",
    );
  }
  console.log("Schema ready");
} catch (e) {
  await c.rollback();
  console.error(
    e instanceof Error
      ? e.message.replaceAll(pw, "[redacted]")
      : "Migration failed",
  );
  process.exitCode = 1;
} finally {
  c.destroy();
  await pool.end();
}
