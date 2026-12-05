import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { createTestDb, type Db } from "../shared/db";
import { reviewApplication } from "../features/applications/service";
import { GET as wishCategories } from "../../app/api/wish-categories/route";

let db: Db;
vi.mock("../shared/db", async importOriginal => ({
  ...await importOriginal<typeof import("../shared/db")>(), getDb: async () => db,
}));
vi.mock("../shared/admin-session", () => ({ requireUser: async () => ({ id: "admin_001", role: "admin" }) }));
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
  const response = await wishCategories();
  expect(response.status).toBe(200);
  const { data } = await response.json();
  expect(data[0]).toEqual({ id: "category_003", name: "小吃炸物", vote_count: 2, has_wished: false });
  expect(data).toHaveLength(6);
  expect(data.at(-1).vote_count).toBe(0);
});
