import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { NextRequest } from "next/server";
import { createTestDb, type Db } from "../shared/db";
import { reviewApplication } from "../features/applications/service";
import { GET as wishCategories } from "../../app/api/wish-categories/route";
import { GET as getApplications } from "../../app/api/applications/route";
import { PATCH as patchApplication } from "../../app/api/applications/[id]/route";

let db: Db;
vi.mock("../shared/db", async importOriginal => ({
  ...await importOriginal<typeof import("../shared/db")>(), getDb: async () => db,
}));
beforeAll(async () => { db = await createTestDb({ seed: true }); }, 30000);
afterAll(async () => { await db.close(); });

test("同場地時段衝突時維持待審，改至空時段後只建立一場", async () => {
  const id = "application_002";
  await expect(reviewApplication(id, { status: "approved" })).rejects.toMatchObject({ status: 409, code: "SCHEDULE_CONFLICT" });
  expect((await db.query("SELECT status FROM applications WHERE id=$1", [id])).rows).toEqual([{ status: "pending" }]);
  await db.query("UPDATE applications SET service_date='2099-01-02' WHERE id=$1", [id]);
  const attempts = await Promise.allSettled([reviewApplication(id, { status: "approved" }), reviewApplication(id, { status: "approved" })]);
  expect(attempts.filter(result => result.status === "fulfilled")).toHaveLength(1);
  expect((await db.query("SELECT application_id FROM events WHERE application_id=$1", [id])).rows).toEqual([{ application_id: id }]);
});

test("食物種類依實際票數排序，保留零票，不揭露投票人", async () => {
  const response = await wishCategories(new NextRequest("http://localhost/api/wish-categories", {
    headers: { cookie: "vendor_session=vendor_session_001" },
  }));
  expect(response.status).toBe(200);
  const { data } = await response.json();
  expect(data[0]).toEqual({ id: "category_003", name: "小吃炸物", vote_count: 2, has_wished: false });
  expect(data).toHaveLength(6);
  expect(data.at(-1).vote_count).toBe(0);
});

test("沿用餐車入口的 session，從資料庫取得廠商歸屬並限制查詢", async () => {
  const url = "http://localhost/api/applications";
  const headers = { cookie: "vendor_session=vendor_session_002" };
  const listed = await getApplications(new NextRequest(url, { headers }));
  expect(listed.status).toBe(200);
  const { data } = await listed.json();
  expect(data.length).toBeGreaterThan(0);
  expect(data.every((row: { vendor_id: string }) => row.vendor_id === "vendor_002")).toBe(true);
});

test.each([[401, ""], [403, "vendor_session=vendor_session_002"]] as const)(
  "未具校方權限的審核請求回傳 %i",
  async (status, cookie) => {
    const id = "application_002";
    const before = await db.query("SELECT status FROM applications WHERE id=$1", [id]);
    const response = await patchApplication(new NextRequest("http://localhost/api/applications/" + id, {
      method: "PATCH", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify({ status: "approved" }),
    }), { params: Promise.resolve({ id }) });
    expect(response.status).toBe(status);
    expect((await db.query("SELECT status FROM applications WHERE id=$1", [id])).rows).toEqual(before.rows);
  },
);
