import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { Secret, TOTP } from "otpauth";
import QRCode from "qrcode";
import { z } from "zod";
import { audit, credentials, Fault, type User } from "./models.ts";
import { digest, rows, verify, write, type DB } from "./db.ts";

const code = z.string().trim().max(40);
const password = z.string().min(1).max(128);
export const login = credentials.extend({ code: code.optional() });
export const action = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("start"), password }),
  z.strictObject({
    action: z.literal("enable"),
    ticket: z.string().max(512),
    code,
  }),
  z.strictObject({ action: z.literal("disable"), password, code }),
]);
const key = process.env.MFA_KEY;
export const configured = !!key && /^[a-f0-9]{64}$/.test(key);
function material() {
  if (!configured)
    throw new Fault(
      503,
      "Authenticator key unavailable. Contact the operator.",
    );
  return Buffer.from(key!, "hex");
}
function seal(text: string, context: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", material(), iv);
  cipher.setAAD(Buffer.from(context));
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}
function open(input: string, context: string) {
  const data = Buffer.from(input, "base64url");
  const secret = material();
  try {
    const cipher = createDecipheriv(
      "aes-256-gcm",
      secret,
      data.subarray(0, 12),
    );
    cipher.setAAD(Buffer.from(context));
    cipher.setAuthTag(data.subarray(12, 28));
    return Buffer.concat([
      cipher.update(data.subarray(28)),
      cipher.final(),
    ]).toString("utf8");
  } catch {
    throw new Fault(403, "Unable to verify authenticator setup or key");
  }
}
function counter(secret: string, token: string, last: number | null) {
  const otp = new TOTP({ secret: Secret.fromBase32(secret) });
  const timestamp = Date.now();
  const delta = /^\d{6}$/.test(token)
    ? otp.validate({ token, timestamp, window: 1 })
    : null;
  const step = otp.counter({ timestamp }) + (delta ?? 0);
  if (delta === null || (last !== null && step <= last))
    throw new Fault(401, "Invalid or already used code. Try a new code.");
  return step;
}
// The caller holds the account row lock until session creation commits.
export async function factor(c: DB, user: Record<string, any>, token: string) {
  if (/^[a-fA-F0-9]{32}$/.test(token)) {
    const list: string[] = user.recovery_hashes ?? [];
    const index = list.indexOf(digest(token.toLowerCase()));
    if (index < 0)
      throw new Fault(401, "Invalid or already used recovery code");
    list.splice(index, 1);
    await write(c, "UPDATE account SET recovery_hashes=? WHERE id=?", [
      JSON.stringify(list),
      user.id,
    ]);
    await audit(c, user as User, "accounts", user.id, "Used recovery code", {
      remaining: list.length,
    });
    return;
  }
  const step = counter(
    open(user.mfa_secret, "account:" + user.id),
    token,
    user.mfa_counter,
  );
  await write(c, "UPDATE account SET mfa_counter=? WHERE id=?", [
    step,
    user.id,
  ]);
}
export async function manage(c: DB, u: User, session: string, body: unknown) {
  const input = action.parse(body);
  const [user] = await rows(c, "SELECT * FROM account WHERE id=? FOR UPDATE", [
    u.id,
  ]);
  if (
    "password" in input &&
    !(await verify(input.password, user.password_hash))
  )
    throw new Fault(422, "Check your password");
  const context = "setup:" + u.id + ":" + session;
  if (input.action === "disable") {
    if (!user.mfa_secret) throw new Fault(409, "MFA is already disabled");
    await factor(c, user, input.code);
    await write(
      c,
      "UPDATE account SET mfa_secret=NULL,mfa_counter=NULL,recovery_hashes=NULL WHERE id=?",
      [u.id],
    );
    await write(c, "DELETE FROM login_session WHERE user_id=?", [u.id]);
    await audit(c, u, "accounts", u.id, "Disabled MFA", {});
    return { ok: true };
  }
  if (user.mfa_secret) throw new Fault(409, "MFA is already enabled");
  if (input.action === "start") {
    const otp = new TOTP({
      issuer: "M-SHIELD",
      label: u.username,
      secret: new Secret({ size: 20 }),
    });
    const secret = otp.secret.base32;
    return {
      secret,
      ticket: seal(
        JSON.stringify({ secret, expires: Date.now() + 600000 }),
        context,
      ),
      qr: await QRCode.toDataURL(otp.toString(), { width: 220 }),
    };
  }
  const { secret, expires } = JSON.parse(open(input.ticket, context));
  if (expires <= Date.now())
    throw new Fault(422, "Setup expired. Start again.");
  const step = counter(secret, input.code, null);
  const codes = Array.from({ length: 8 }, () =>
    randomBytes(16).toString("hex"),
  );
  await write(
    c,
    "UPDATE account SET mfa_secret=?,mfa_counter=?,recovery_hashes=? WHERE id=?",
    [
      seal(secret, "account:" + u.id),
      step,
      JSON.stringify(codes.map(digest)),
      u.id,
    ],
  );
  await write(c, "DELETE FROM login_session WHERE user_id=? AND token<>?", [
    u.id,
    session,
  ]);
  await audit(c, u, "accounts", u.id, "Enabled MFA", {});
  return { codes };
}
