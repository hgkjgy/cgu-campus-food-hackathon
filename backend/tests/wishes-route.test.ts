import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { GET as CATEGORIES } from "../../app/api/wish-categories/route";
import { POST as WISH } from "../../app/api/wishes/route";
import { DELETE as UNWISH } from "../../app/api/wishes/[category_id]/route";
import { getDb, type Db } from "../shared/db/client";
import { createTestDb } from "../shared/db/testing";

vi.mock("../shared/db/client", async importOriginal => ({
  ...await importOriginal<typeof import("../shared/db/client")>(), getDb: vi.fn(),
}));
// 共用提供者目前只認得 student_001；兩位學生的隔離用 mock 身分測。
vi.mock("../shared/auth", async importOriginal => ({
  ...await importOriginal<typeof import("../shared/auth")>(),
  developmentAuthProvider: {
    async getCurrentUser(request: NextRequest) {
      const [role, id] = (request.headers.get("x-test-user") ?? "").split(":");
      return role && id ? { id, role } : null;
    },
  },
}));

const origin = "http://localhost";
function request(path: string, user: string, method = "GET", data?: unknown, headers: Record<string, string> = {}) {
  return new NextRequest(origin + "/api/" + path, {
    method, body: data === undefined ? undefined : JSON.stringify(data),
    headers: { "x-test-user": user, "Content-Type": "application/json", Origin: origin, ...headers },
  });
}
const s1 = "student:student_001";
const s2 = "student:student_002";
const wish = (categoryId: unknown, user = s1, extra = {}, headers = {}) =>
  WISH(request("wishes", user, "POST", { category_id: categoryId, ...extra }, headers));
const unwish = (categoryId: string, user = s1, headers = {}) =>
  UNWISH(request("wishes/" + categoryId, user, "DELETE", undefined, headers), { params: Promise.resolve({ category_id: categoryId }) });
async function categories(user: string) {
  const { data } = await (await CATEGORIES(request("wish-categories", user))).json();
  return Object.fromEntries((data as { id: string; vote_count: number; has_wished: boolean }[])
    .map(item => [item.id, [item.vote_count, item.has_wished]]));
}

describe("學生許願與取消", () => {
  let db: Db;
  const count = async (table: string) =>
    (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`)).rows[0]?.n;
  beforeAll(async () => {
    db = await createTestDb({ seed: true });
    vi.mocked(getDb).mockResolvedValue(db);
  });
  afterAll(async () => { await db?.close(); });

  it("未登入、非學生、別站來源都不能許願或取消，票數不變", async () => {
    const before = await count("wishes");
    expect((await wish("category_001", "")).status).toBe(401);
    expect((await wish("category_001", "vendor:vendor_user_001")).status).toBe(403);
    expect((await wish("category_001", "admin:admin_001")).status).toBe(403);
    expect((await unwish("category_003", "")).status).toBe(401);
    expect((await unwish("category_003", "admin:admin_001")).status).toBe(403);
    const crossSite = await wish("category_001", s1, {}, { Origin: "https://evil.example" });
    expect(crossSite.status).toBe(403);
    expect((await crossSite.json()).error.code).toBe("CSRF_REJECTED");
    expect((await unwish("category_003", s1, { Origin: "https://evil.example" })).status).toBe(403);
    expect(await count("wishes")).toBe(before);
  });

  it("種類不存在回 404，請求帶 student_id 一律拒絕", async () => {
    const missing = await wish("category_999");
    expect(missing.status).toBe(404);
    expect((await missing.json()).error.code).toBe("CATEGORY_NOT_FOUND");
    expect((await wish(undefined)).status).toBe(400);
    expect((await wish("category_001", s1, { student_id: "student_002" })).status).toBe(400);
    expect((await db.query("SELECT 1 FROM wishes WHERE category_id = 'category_001'")).rows).toHaveLength(0);
  });

  it("許願加一票，重複與同時送出都只算一票，且不建立場次或申請", async () => {
    const events = await count("events");
    const applications = await count("applications");
    const created = await wish("category_001");
    expect(created.status).toBe(201);
    await expect(created.json()).resolves.toEqual({ data: { category_id: "category_001", has_wished: true, vote_count: 1 } });

    const again = await wish("category_001");
    expect(again.status).toBe(409);
    expect((await again.json()).error.code).toBe("WISH_ALREADY_EXISTS");

    const burst = await Promise.all(Array.from({ length: 5 }, () => wish("category_002")));
    expect(burst.map(response => response.status).sort()).toEqual([201, 409, 409, 409, 409]);

    expect(await categories(s1)).toMatchObject({ category_001: [1, true], category_002: [1, true] });
    expect(await count("events")).toBe(events);
    expect(await count("applications")).toBe(applications);
  });

  it("兩位學生各算一票，取消只影響自己的票，沒有票時回 404", async () => {
    // 範例資料：小吃炸物有 student_001 與 student_002 各一票。
    expect((await wish("category_001", s2)).status).toBe(201);
    expect(await categories(s2)).toMatchObject({ category_001: [2, true], category_004: [1, false] });

    const removed = await unwish("category_003", s2);
    expect(removed.status).toBe(200);
    await expect(removed.json()).resolves.toEqual({ data: { category_id: "category_003", has_wished: false, vote_count: 1 } });
    expect(await categories(s1)).toMatchObject({ category_003: [1, true] });

    // student_002 沒投過飲料，不能把 student_001 的那一票取消掉。
    const notMine = await unwish("category_004", s2);
    expect(notMine.status).toBe(404);
    expect((await notMine.json()).error.code).toBe("WISH_NOT_FOUND");
    expect((await unwish("category_003", s2)).status).toBe(404);
    expect(await categories(s1)).toMatchObject({ category_004: [1, true] });
  });

  it("回應不含任何投票者身分", async () => {
    const body = JSON.stringify(await (await CATEGORIES(request("wish-categories", "admin:admin_001"))).json());
    expect(body).not.toContain("student_00");
  });
});
