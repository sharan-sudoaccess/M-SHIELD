import mysql, {
  type PoolConnection,
  type RowDataPacket,
  type ResultSetHeader,
} from "mysql2/promise";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

export function required(key: string) {
  const value = process.env[key];
  if (!value) throw new Error("Missing configuration: " + key);
  return value;
}
export const database = process.env.DB_NAME ?? "mshield";
if (!/^mshield(?:_[a-z0-9_]+)?$/.test(database))
  throw Error("Use mshield or mshield_<suffix>");
export function connect(migration = false) {
  return mysql.createPool({
    host: process.env.DB_HOST ?? "127.0.0.1",
    socketPath: process.env.DB_SOCKET || undefined,
    port: Number(process.env.DB_PORT ?? 3306),
    database,
    user: migration ? "root" : "mshield_app",
    password: required(migration ? "MYSQL_ROOT_PASSWORD" : "DB_PASSWORD"),
    dateStrings: true,
    timezone: "Z",
    connectionLimit: 10,
    queueLimit: 64,
    charset: "utf8mb4",
  });
}
export type DB = PoolConnection;
export async function rows(c: DB, sql: string, args: any[] = []) {
  return (await c.execute<RowDataPacket[]>(sql, args))[0];
}
export async function write(c: DB, sql: string, args: any[] = []) {
  return (await c.execute<ResultSetHeader>(sql, args))[0];
}
export const digest = (s: string | Buffer) =>
  createHash("sha256").update(s).digest("hex");
export async function hash(
  password: string,
  salt = randomBytes(16).toString("hex"),
) {
  const bytes = await new Promise<Buffer>((ok, fail) =>
    scrypt(
      password,
      salt,
      64,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (err, b) => (err ? fail(err) : ok(b)),
    ),
  );
  return salt + ":" + bytes.toString("hex");
}
export async function verify(password: string, saved: string) {
  const calculated = await hash(password, saved.split(":")[0]);
  return (
    saved.length === calculated.length &&
    timingSafeEqual(Buffer.from(saved), Buffer.from(calculated))
  );
}
