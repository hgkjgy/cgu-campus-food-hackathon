import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { getDb } from "./db/client";
import { HttpError } from "./http";
import type { User } from "../../contract/entities";

export { hashPassword, verifyPassword } from "./password";

const COOKIE_NAME = "campusfood_session";
const SESSION_SECONDS = 60 * 60 * 24 * 7;

export type AuthUser = User & { vendor_id: string | null };

function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// secure 依請求實際是否走 HTTPS 決定：區網 IP 走 HTTP 展示時，帶 Secure 的 cookie 瀏覽器不會存。
export function isSecureRequest(request: Pick<NextRequest, "headers" | "url">): boolean {
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",", 1)[0]?.trim().toLowerCase();
  if (forwarded) return forwarded === "https";
  return new URL(request.url).protocol === "https:";
}

export async function createSession(userId: string, secure: boolean): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  await (await getDb()).query(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '7 days')",
    [tokenHash(token), userId],
  );
  (await cookies()).set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: SESSION_SECONDS,
  });
}

export async function clearSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE_NAME)?.value;
  if (token) await (await getDb()).query("DELETE FROM sessions WHERE token_hash = $1", [tokenHash(token)]);
  jar.delete(COOKIE_NAME);
}

export async function currentUser(): Promise<AuthUser | null> {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  return token ? userForToken(token) : null;
}

export async function userForToken(token: string): Promise<AuthUser | null> {
  const result = await (await getDb()).query<AuthUser>(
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
