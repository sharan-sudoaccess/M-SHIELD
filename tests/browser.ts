import { writeFileSync } from "node:fs";
import { TOTP, Secret } from "otpauth";
import { randomBytes } from "node:crypto";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: process.env.CHROME });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
  });
  page.setDefaultTimeout(5000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:" + (process.env.PORT || 3000));
  await page.locator("input").first().fill("admin");
  await page.locator("input[type=password]").fill(process.env.ADMIN_PASSWORD!);
  await page.locator("button[type=submit],form button").last().click();
  await page.getByText("Overview", { exact: true }).first().waitFor();
  await page.getByText("Demo data", { exact: true }).waitFor();
  if (process.env.SCREENSHOT)
    await page.screenshot({
      path: "docs/screenshots/overview.png",
      fullPage: true,
    });
  await page.locator("nav").getByText("Incidents").click();
  await page.getByLabel("Search", { exact: true }).fill("ClearVale");
  await page.locator("tbody button").first().click();
  await page.getByLabel("Note", { exact: true }).waitFor();
  await page.locator("#field-status").selectOption("Investigating");
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.locator("dialog").waitFor({ state: "hidden" });
  await page.locator("tbody button").first().click();
  assert.equal(
    await page.locator("#field-status").inputValue(),
    "Investigating",
  );
  await page.getByLabel("Close", { exact: true }).click();
  await page.getByRole("button", { name: /Deadline alerts:/ }).click();
  await page.locator(".alertItem").first().waitFor();
  await page.getByLabel("Close", { exact: true }).click();
  await page.locator("nav").getByText("Reports").click();
  await page.getByText("Generate review").click();
  await page.getByText("Download review JSON").waitFor();
  const agenda = page.waitForEvent("download");
  await page.getByText("Export deadlines (.ics)").click();
  assert.equal((await agenda).suggestedFilename(), "mshield-deadlines.ics");
  const download = page.waitForEvent("download");
  await page.getByText("Download executive PDF").click();
  const pdf = await download;
  assert.equal(await pdf.failure(), null);
  if (process.env.REPORT_PATH) await pdf.saveAs(process.env.REPORT_PATH);
  await page.locator(".targets button").filter({ hasText: "Overdue" }).click();
  assert.equal(await page.getByLabel("Filter").inputValue(), "Overdue");
  await page.locator("nav").getByText("Findings").click();
  await page.getByText("Import report").click();
  await page.getByLabel("Target application").selectOption({ index: 1 });
  const title = "Example " + Date.now();
  await page.getByLabel("Report file").setInputFiles({
    name: "example.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "title,severity,discovered_date\n" + title + ",Low,2026-06-12",
    ),
  });
  await page.getByText("Preview findings").click();
  await page.getByRole("button", { name: "Import 1 finding" }).click();
  await page.locator("tbody").getByText(title).waitFor();
  for (const title of [
    "Intelligence",
    "Findings",
    "Devices",
    "Applications",
    "Permissions",
    "Analysts",
    "Reports",
    "Audit log",
    "Users",
    "Overview",
  ]) {
    await page.locator("nav").getByText(title, { exact: true }).click();
    await page
      .locator("main header")
      .first()
      .getByText(title, { exact: true })
      .waitFor();
  }
  const username = "mfa" + randomBytes(6).toString("hex");
  const password = randomBytes(20).toString("hex");
  const response = await page.request.post(
    new URL("/api/accounts", page.url()).href,
    {
      headers: { origin: new URL(page.url()).origin, "X-MShield": "1" },
      data: { username, password, role: "viewer", analyst_id: null },
    },
  );
  assert.equal(response.status(), 200);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel("Navigation", { exact: true }).click();
  await page.locator("nav").getByText("Incidents").click();
  assert.ok(
    await page
      .locator("td[data-field=incident_id] button")
      .first()
      .evaluate((e) => e.clientHeight < 32),
  );
  assert.ok(
    await page
      .locator("td[data-field=title]")
      .first()
      .evaluate((e) => e.clientWidth >= 180),
  );
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.getByLabel("Navigation", { exact: true }).click();
  await page.getByLabel("Sign out").click();
  await page.locator("input[type=password]").waitFor();
  async function signIn() {
    await page.locator("input[name=username]").fill(username);
    await page.locator("input[name=password]").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
  }
  await signIn();
  await page.getByLabel("Account security").click();
  await page.getByLabel("Current password").fill(password);
  await page.getByText("Set up authenticator").click();
  const qr = page.getByAltText("Authenticator setup QR code");
  await qr.waitFor();
  assert.ok(await qr.evaluate((e) => (e as HTMLImageElement).naturalWidth > 0));
  const otp = new TOTP({
    secret: Secret.fromBase32(await page.locator("code.codes").innerText()),
  });
  await page.getByLabel("Six-digit code").fill(otp.generate());
  await page.getByText("Enable two-factor authentication").click();
  await page.getByText("Save your recovery codes").waitFor();
  const codes = await page.locator(".codes code").allInnerTexts();
  assert.equal(codes.length, 8);
  await page.getByLabel("I saved my recovery codes").check();
  await page.getByText("Done", { exact: true }).click();
  await page.getByLabel("Navigation", { exact: true }).click();
  await page.getByLabel("Sign out").click();
  await signIn();
  await page.getByLabel("Authenticator or recovery code").fill(codes[0]);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("Account security").click();
  await page.getByText(/7 recovery codes left/).waitFor();
  if (process.env.RECOVERY_FIXTURE)
    writeFileSync(
      process.env.RECOVERY_FIXTURE,
      JSON.stringify({ username, password, secret: otp.secret.base32 }),
      { mode: 0o600, flag: "wx" },
    );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
