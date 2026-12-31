import { TOTP, Secret } from "otpauth";
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
const origin = "http://127.0.0.1:" + (process.env.PORT || 3000);
function client() {
  let cookie = "";
  return async (
    path: string,
    body?: object,
    status = 200,
    method = body ? "POST" : "GET",
  ) => {
    const response = await fetch(origin + "/api/" + path, {
      method,
      headers: {
        origin,
        cookie,
        "X-MShield": "1",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    assert.equal(
      response.status,
      status,
      method + " " + path + " returned " + response.status,
    );
    if (response.headers.has("set-cookie"))
      cookie = response.headers.get("set-cookie")!.split(";")[0];
    return response.headers.get("content-type")?.includes("json")
      ? response.json()
      : response.text();
  };
}
test("disposable demo workspace", async (t) => {
  const admin = client(),
    viewer = client(),
    analyst = client();
  const password = randomBytes(16).toString("hex"),
    suffix = password.slice(0, 8);
  await t.test("authentication and request headers", async () => {
    await admin("workspace", undefined, 401);
    assert.equal(
      (await fetch(origin + "/api/login", { method: "POST" })).status,
      403,
    );
    await admin("login", { username: "admin", password }, 401);
    await admin("login", {
      username: "admin",
      password: process.env.ADMIN_PASSWORD,
    });
  });
  const d = await admin("workspace");
  assert.equal(d.demo, true, "Tests require an isolated demo database");
  assert.ok(!JSON.stringify(d).includes("password_hash"));
  const { id: aid } = await admin("analysts", {
    name: "Test",
    email: suffix + "@example.org",
    role: "Responder",
  });
  for (const [role, call] of [
    ["viewer", viewer],
    ["analyst", analyst],
  ] as const) {
    const username = role + suffix;
    await admin("accounts", {
      username,
      password,
      role,
      analyst_id: role === "viewer" ? null : aid,
    });
    await call("login", { username, password });
  }
  await t.test(
    "authorized assessments, stale previews and PDF access",
    async () => {
      const record = {
        title: "Assessment " + suffix,
        severity: "Low",
        discovered_date: "2026-06-12",
      };
      const body = {
        format: "json",
        app_id: d.apps[0].app_id,
        text: JSON.stringify([record, record]),
      };
      await viewer("assessments", body, 403);
      await analyst("assessments", body, 403);
      await admin(
        "assessments",
        { ...body, text: JSON.stringify([record, {}]) },
        422,
      );
      const result = await admin("assessments", body);
      assert.equal(result.preview[1].duplicate, true);
      assert.equal(
        (await admin("workspace")).findings.length,
        d.findings.length,
      );
      const write = { ...body, confirmation: result.token };
      assert.deepEqual(await admin("assessments", write), {
        count: 1,
        skipped: 1,
      });
      await admin("assessments", write, 409);
      assert.equal(
        (await admin("workspace")).findings.length,
        d.findings.length + 1,
      );
      await client()("reports/executive.pdf", undefined, 401);
      assert.ok((await viewer("reports/executive.pdf")).startsWith("%PDF-"));
    },
  );
  await t.test("verification is bound to saved remediation", async () => {
    const v = {
      app_id: d.apps[0].app_id,
      title: "Synthetic " + suffix,
      description: "Test",
      severity: "Low",
      discovered_date: "2026-04-05",
      cve_ref: "CVE-2099-0001",
      state: "Fixed",
      remediation: "Installed patch",
    };
    const { id } = await admin("findings", v);
    const url = "findings/" + id;
    const record = async () =>
      (await admin("workspace")).findings.find((x: any) => x.vuln_id === id);
    await admin(url, { ...v, verify_fix: true }, 200, "PUT");
    assert.equal((await record()).verified_by, "admin");
    await admin(url, { ...v, remediation: "Changed" }, 200, "PUT");
    assert.equal((await record()).verified_at, null);
  });
  await t.test("private review ranges and redaction", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const request = { from: today, to: today };
    await viewer("reports/review", request, 403);
    await analyst("reports/review", request, 403);
    await admin("reports/review", { ...request, from: "2001-01-01" }, 422);
    const report = await admin("reports/review", request);
    assert.ok(report.counts.enabled_accounts >= 3);
    assert.ok(
      report.events.length &&
        report.events.every(
          (r: any) =>
            !Object.hasOwn(r, "details") && r.created_at.startsWith(today),
        ),
    );
  });
  await t.test("roles and bulk validation", async () => {
    assert.equal((await viewer("workspace")).accounts, undefined);
    await viewer("devices", {}, 403);
    await analyst("accounts", {}, 403);
    const row = {
      name: "Device " + suffix,
      os_type: "Android",
      os_version: "15",
      owner_name: "QA",
      department: "Testing",
      status: "Active",
    };
    await admin(
      "import",
      { format: "json", text: JSON.stringify([row, {}]) },
      422,
    );
    assert.equal((await admin("workspace")).devices.length, d.devices.length);
    await admin("import", {
      format: "csv",
      text: Object.keys(row).join(",") + "\n" + Object.values(row).join(","),
    });
    assert.equal(
      (await admin("workspace")).devices.length,
      d.devices.length + 1,
    );
  });
  const item = {
    vuln_id: d.findings[0].vuln_id,
    title: "Test " + suffix,
    assigned_analyst_id: aid,
    status: "Open",
    priority: "High",
    due_date: null,
    duplicate_of: null,
    resolution: "",
  };
  const { id } = await admin("incidents", item);
  const path = "incidents/" + id;
  await t.test("assignment, resolution and revision checks", async () => {
    await analyst(
      "incidents/" + d.incidents[0].incident_id + "/notes",
      { body: "Test" },
      403,
    );
    await analyst(
      path,
      { ...item, status: "Resolved", revision: 1 },
      422,
      "PUT",
    );
    const edit = { ...item, status: "Investigating", revision: 1 };
    await analyst(path, edit, 200, "PUT");
    await admin(path, edit, 409, "PUT");
    assert.equal((await admin(path)).history[0].changed_by, "analyst" + suffix);
  });
  await t.test("notes, attachments and session revocation", async () => {
    await analyst(path + "/notes", { body: "Review" });
    await analyst(path + "/evidence", {
      filename: "example.txt",
      data: "dGVzdA==",
    });
    const detail = await admin(path);
    assert.equal(detail.notes[0].body, "Review");
    const file = "evidence/" + detail.files[0].id;
    assert.equal(await admin(file), "test");
    await viewer(file, undefined, 403);
    assert.equal(await analyst(file), "test");
    const other = client();
    const { id: oid } = await admin("analysts", {
      name: "Other",
      email: "other" + suffix + "@example.org",
      role: "Responder",
    });
    await admin("accounts", {
      username: "other" + suffix,
      password,
      role: "analyst",
      analyst_id: oid,
    });
    await other("login", { username: "other" + suffix, password });
    assert.deepEqual((await other(path)).files, []);
    await other(file, undefined, 404);
    const request = path + "/handoff";
    await analyst(request, {
      action: "request",
      to: oid,
      revision: 2,
      reason: "Follow up",
    });
    await other(file, undefined, 404);
    await analyst(request, { action: "approve", revision: 3 }, 403);
    await admin(request, { action: "approve", revision: 2 }, 409);
    await admin(request, { action: "approve", revision: 3 });
    await analyst(file, undefined, 404);
    assert.equal(await other(file), "test");
    await viewer("logout", {});
    await viewer("workspace", undefined, 401);
  });

  await t.test(
    "MFA sessions, one-time codes, recovery and removal",
    async () => {
      const login = { username: "viewer" + suffix, password };
      const first = client(),
        second = client();
      await first("login", login);
      await second("login", login);
      const enrollment = await first("mfa", { action: "start", password });
      const otp = new TOTP({ secret: Secret.fromBase32(enrollment.secret) });
      const confirm = {
        action: "enable",
        ticket: enrollment.ticket,
        code: otp.generate(),
      };
      await second("mfa", confirm, 403);
      await first("mfa", { ...confirm, code: "bad" }, 422);
      const { codes } = await first("mfa", confirm);
      assert.equal(new Set(codes).size, 8);
      await second("workspace", undefined, 401);
      assert.equal((await second("login", login)).mfaRequired, true);
      await second("workspace", undefined, 401);
      await second("login", { ...login, code: confirm.code }, 401);
      await second("login", { ...login, code: codes[0] });
      assert.equal((await second("workspace")).user.remaining, 7);
      const third = client();
      await third("login", { ...login, code: codes[0] }, 401);
      await third("login", {
        ...login,
        code: otp.generate({ timestamp: Date.now() + 30000 }),
      });
      const visible = JSON.stringify(await admin("workspace"));
      assert.ok(
        !visible.includes(enrollment.secret) &&
          !visible.includes(codes[0]) &&
          !visible.includes("recovery_hashes"),
      );
      await first("mfa", { action: "disable", password, code: codes[1] });
      await third("workspace", undefined, 401);
      await first("login", login);
      assert.equal((await first("workspace")).user.mfa, 0);
    },
  );
});
