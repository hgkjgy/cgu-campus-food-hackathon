import { developmentAuthProvider } from "../shared/auth";
import { createHash, randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as login } from "../../app/api/auth/login/route";
import { POST as logout } from "../../app/api/auth/logout/route";
import { GET as session } from "../../app/api/auth/session/route";
import { ensureSeedCredentials } from "../shared/db/credentials";
import { createTestDb } from "../shared/db/testing";
import { getDb, type Db } from "../shared/db/client";

let db: Db;
const password = randomBytes(24).toString("hex");
const cookieName = "campusfood_session";
const values = new Map<string, string>();
const cookieJar = {
  get: (name: string) => values.has(name) ? { value: values.get(name) } : undefined,
  set: vi.fn((name: string, value: string) => values.set(name, value)),
  delete: (name: string) => values.delete(name),
};

vi.mock("next/headers", () => ({ cookies: async () => cookieJar }));
vi.mock("../shared/db/client", async importOriginal => ({
  ...await importOriginal<typeof import("../shared/db/client")>(),
  getDb: vi.fn(),
}));

// Windows 的 CI 上開 PGlite 要好幾秒，hook 的時間上限放寬。
vi.setConfig({ hookTimeout: 30_000 });

beforeAll(async () => {
  db = await createTestDb({ seed: true });
  vi.mocked(getDb).mockResolvedValue(db);
  expect(await ensureSeedCredentials(db, password)).toBe("created");
});

beforeEach(async () => {
  values.clear();
  cookieJar.set.mockClear();
  await db.query("DELETE FROM sessions");
});

afterAll(async () => { await db?.close(); });

function request(action: string, body: Record<string, string>) {
  return new NextRequest(`http://localhost/api/auth/${action}`, {
    method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost" },
    body: JSON.stringify(body),
  });
}

async function sessionCount(): Promise<number> {
  const { rows } = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM sessions");
  return rows[0]?.n ?? -1;
}

function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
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

describe("登入失敗路徑", () => {
  it("密碼錯誤回 401 INVALID_CREDENTIALS，不新增 session、不設 cookie", async () => {
    const response = await login(request("login", { user_id: "admin_001", password: "incorrect-password" }));
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: { code: "INVALID_CREDENTIALS" } });
    expect(await sessionCount()).toBe(0);
    expect(cookieJar.set).not.toHaveBeenCalled();
    expect(values.has(cookieName)).toBe(false);
  });

  it("Origin 與請求網址不同來源時回 403 CSRF_REJECTED，不新增 session、不設 cookie", async () => {
    const cross = new NextRequest("http://localhost/api/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json", Origin: "http://evil.example" },
      body: JSON.stringify({ user_id: "admin_001", password }),
    });
    const response = await login(cross);
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: { code: "CSRF_REJECTED" } });
    expect(await sessionCount()).toBe(0);
    expect(cookieJar.set).not.toHaveBeenCalled();
  });

  it("沒有密碼的帳號與不存在的帳號和密碼錯誤一樣回 401", async () => {
    const saved = await db.query<{ password_hash: string }>(
      "DELETE FROM user_credentials WHERE user_id = 'student_002' RETURNING password_hash",
    );
    try {
      for (const userId of ["student_002", "nobody"]) {
        const response = await login(request("login", { user_id: userId, password }));
        expect(response.status, userId).toBe(401);
        expect(await response.json()).toMatchObject({ error: { code: "INVALID_CREDENTIALS" } });
      }
    } finally {
      await db.query("INSERT INTO user_credentials (user_id, password_hash) VALUES ('student_002', $1)",
        [saved.rows[0]?.password_hash]);
    }
    expect(await sessionCount()).toBe(0);
    expect(cookieJar.set).not.toHaveBeenCalled();
  });
});

describe("三種角色共用登入", () => {
  it.each([
    ["admin_001", "admin", null],
    ["vendor_user_001", "vendor", "vendor_001"],
    ["vendor_user_002", "vendor", "vendor_002"],
    ["student_001", "student", null],
    ["student_002", "student", null],
  ] as const)("範例帳號 %s 有密碼、能登入，共用身分來源認得它的 session", async (userId, role, vendorId) => {
    const response = await login(request("login", { user_id: userId, password }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ data: { id: userId, role, vendor_id: vendorId } });
    const incoming = new NextRequest("http://localhost/api/orders", {
      headers: { cookie: cookieName + "=" + values.get(cookieName) },
    });
    expect(await developmentAuthProvider.getCurrentUser(incoming)).toEqual({ id: userId, role });
  });

  it("session cookie 的 Secure 依請求是否為 HTTPS 決定，不看 NODE_ENV", async () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      await login(request("login", { user_id: "student_001", password }));
      expect(cookieJar.set).toHaveBeenLastCalledWith(cookieName, expect.any(String),
        expect.objectContaining({ secure: false }));
      const forwarded = request("login", { user_id: "student_001", password });
      forwarded.headers.set("x-forwarded-proto", "https");
      await login(forwarded);
      expect(cookieJar.set).toHaveBeenLastCalledWith(cookieName, expect.any(String),
        expect.objectContaining({ secure: true }));
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("session", () => {
  async function signIn(): Promise<string> {
    expect((await login(request("login", { user_id: "admin_001", password }))).status).toBe(200);
    const token = values.get(cookieName);
    if (!token) throw new Error("登入後沒有 cookie");
    return token;
  }

  it("資料庫存的是 token 的雜湊，不是 cookie 裡的原文", async () => {
    const token = await signIn();
    const { rows } = await db.query<{ token_hash: string }>("SELECT token_hash FROM sessions");
    expect(rows).toEqual([{ token_hash: sha256(token) }]);
  });

  it("過期的 session 回 401", async () => {
    const token = randomBytes(32).toString("base64url");
    await db.query(
      "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, 'admin_001', now() - interval '1 hour')",
      [sha256(token)],
    );
    values.set(cookieName, token);
    expect((await session()).status).toBe(401);
    const incoming = new NextRequest("http://localhost/admin", { headers: { cookie: cookieName + "=" + token } });
    expect(await developmentAuthProvider.getCurrentUser(incoming)).toBeNull();
  });

  it("登出刪掉 sessions 那一列，舊 token 再帶回來是 401", async () => {
    const token = await signIn();
    expect(await sessionCount()).toBe(1);
    expect((await logout(request("logout", {}))).status).toBe(200);
    expect(await sessionCount()).toBe(0);
    values.set(cookieName, token);
    expect((await session()).status).toBe(401);
  });
});
