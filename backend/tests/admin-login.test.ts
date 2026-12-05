import { developmentAuthProvider } from "../shared/auth";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { POST as login } from "../../app/api/auth/login/route";
import { POST as logout } from "../../app/api/auth/logout/route";
import { GET as session } from "../../app/api/auth/session/route";
import { hashPassword } from "../shared/admin-session";

let db: PGlite;
const password = randomBytes(24).toString("hex");
const values = new Map<string, string>();
const cookieJar = {
  get: (name: string) => values.has(name) ? { value: values.get(name) } : undefined,
  set: vi.fn((name: string, value: string) => values.set(name, value)),
  delete: (name: string) => values.delete(name),
};

vi.mock("next/headers", () => ({ cookies: async () => cookieJar }));
vi.mock("../shared/admin-db", () => ({
  query: (sql: string, params?: unknown[]) => db.query(sql, params),
}));

beforeAll(async () => {
  db = new PGlite();
  await db.exec(await readFile(new URL("../shared/admin-auth-schema.sql", import.meta.url), "utf8"));
  await db.query("INSERT INTO users (id, role, name, password_hash) VALUES ($1, $2, $3, $4)",
    ["admin_001", "admin", "測試校方", await hashPassword(password)]);
}, 30000);

afterAll(async () => { await db.close(); });

function request(action: string, body: Record<string, string>) {
  return new NextRequest(`http://localhost/api/auth/${action}`, {
    method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost" },
    body: JSON.stringify(body),
  });
}

it("校方帳密登入後能查詢身分，登出後原有的 session 也會失效", async () => {
  expect((await session()).status).toBe(401);
  const rejected = await login(request("login", { user_id: "admin_001", password: "incorrect" }));
  expect(rejected.status).toBe(401);
  expect(cookieJar.set).not.toHaveBeenCalled();

  const signedIn = await login(request("login", { user_id: "admin_001", password }));
  const expected = { data: { id: "admin_001", role: "admin", name: "測試校方", vendor_id: null } };
  expect(signedIn.status).toBe(200);
  expect(await signedIn.json()).toEqual(expected);
  const cookieName = "campusfood_session";
  const token = values.get(cookieName);
  expect(cookieJar.set).toHaveBeenCalledWith(cookieName, expect.any(String),
    expect.objectContaining({ httpOnly: true, sameSite: "lax", path: "/" }));
  expect(await (await session()).json()).toEqual(expected);
  const incoming = new NextRequest("http://localhost/admin", { headers: { cookie: cookieName + "=" + token } });
  expect(await developmentAuthProvider.getCurrentUser(incoming)).toEqual({ id: "admin_001", role: "admin" });
  expect((await logout(request("logout", {}))).status).toBe(200);
  expect(values.has(cookieName)).toBe(false);

  expect(token).toBeTruthy();
  if (token) values.set(cookieName, token);
  expect(await developmentAuthProvider.getCurrentUser(incoming)).toBeNull();
  expect((await session()).status).toBe(401);
});
