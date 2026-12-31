// The browser test writes a temporary fixture only in an isolated CI demo.
// Verify a real TOTP login using the restored account and the original MFA key.
import { readFileSync } from "node:fs";
import { TOTP, Secret } from "otpauth";
import assert from "node:assert/strict";
const { username, password, secret } = JSON.parse(
  readFileSync(process.argv[2], "utf8"),
);
const origin = "http://127.0.0.1:" + process.env.PORT;
const otp = new TOTP({ secret: Secret.fromBase32(secret) });
const response = await fetch(origin + "/api/login", {
  method: "POST",
  headers: { origin, "X-MShield": "1", "Content-Type": "application/json" },
  body: JSON.stringify({
    username,
    password,
    code: otp.generate({ timestamp: Date.now() + 30000 }),
  }),
});
assert.equal(response.status, 200);
assert.ok(response.headers.has("set-cookie"));
assert.deepEqual(await response.json(), { ok: true });
console.log("Restored MFA login verified");
