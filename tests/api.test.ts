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
    await viewer("logout", {});
    await viewer("workspace", undefined, 401);
  });
});
