import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { query } from "./admin-db";
import { HttpError } from "./http";
import type { User } from "../../contract/entities";

const scrypt = promisify(scryptCallback);
const COOKIE_NAME = "campusfood_session";
const SESSION_SECONDS = 60 * 60 * 24 * 7;

export type AuthUser = User & { vendor_id: string | null };

function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const key = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt:${salt}:${key.toString("hex")}`;
}

export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const [algorithm, salt, encodedKey, ...extra] = encoded.split(":");
  if (algorithm !== "scrypt" || salt === undefined || encodedKey === undefined || extra.length !== 0) return false;
  if (!/^[0-9a-f]{32}$/i.test(salt) || !/^[0-9a-f]{128}$/i.test(encodedKey)) return false;
  const expected = Buffer.from(encodedKey, "hex");
  if (expected.length !== 64) return false;
  const actual = (await scrypt(password, salt, 64)) as Buffer;
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function createSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  await query(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '7 days')",
    [tokenHash(token), userId],
  );
  (await cookies()).set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
}

export async function clearSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE_NAME)?.value;
  if (token) await query("DELETE FROM sessions WHERE token_hash = $1", [tokenHash(token)]);
  jar.delete(COOKIE_NAME);
}

export async function currentUser(): Promise<AuthUser | null> {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return null;
  const result = await query<AuthUser>(
    `SELECT u.id, u.role, u.name, v.id AS vendor_id
       FROM sessions s JOIN users u ON u.id = s.user_id
       LEFT JOIN vendors v ON v.user_id = u.id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [tokenHash(token)],
  );
  return result.rows[0] ?? null;
}

export async function requireUser(role?: User["role"]): Promise<AuthUser> {
  const user = await currentUser();
  if (!user) throw new HttpError(401, "UNAUTHENTICATED", "請先登入。");
  if (role !== undefined && user.role !== role) throw new HttpError(403, "FORBIDDEN", "目前帳號無權操作此功能。");
  return user;
}
