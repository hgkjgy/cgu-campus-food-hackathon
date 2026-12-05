import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import demoData from "../../data/demo-data.json";
import { GET } from "../../app/api/reports/events/[event_id]/route";
import { getEventReport } from "../features/reports/service";
import { getDb, type Db } from "../shared/db/client";
import { createTestDb } from "../shared/db/testing";

vi.mock("../shared/db/client", async importOriginal => ({
  ...await importOriginal<typeof import("../shared/db/client")>(), getDb: vi.fn(),
}));

const vendorOne = "vendor_session=vendor_session_001";
const vendorTwo = "vendor_session=vendor_session_002";
const student = "vendor_session=student_session_001";
const admin = { id: "admin_001", role: "admin" as const };
const get = (eventId: string, cookie = "") => GET(
  new NextRequest(`http://localhost/api/reports/events/${eventId}`, { headers: { cookie } }),
  { params: Promise.resolve({ event_id: eventId }) },
);
const eventOne = {
  event_id: "event_001", order_count: 2, portion_count: 3, total_amount: 240,
  items: [{ menu_item_id: "item_001", item_name: "招牌餐盒", unit_price: 80, quantity: 3, total_amount: 240 }],
};

describe("GET /api/reports/events/{event_id}", () => {
  let db: Db;
  beforeAll(async () => {
    db = await createTestDb({ seed: true });
    vi.mocked(getDb).mockResolvedValue(db);
  });
  afterAll(async () => { await db?.close(); });

  it("每個範例場次的統計都等於手算答案，沒有訂單的場次回 0 與空清單", async () => {
    for (const expected of demoData.expected_reports) {
      await expect(getEventReport(db, admin, expected.event_id)).resolves.toEqual(expected);
    }
    const empty = await get("event_005", vendorTwo);
    expect(empty.status).toBe(200);
    await expect(empty.json()).resolves.toEqual({ data: {
      event_id: "event_005", order_count: 0, portion_count: 0, total_amount: 0, items: [],
    } });
  });

  it("廠商只能看自家場次，學生與未登入不能看，場次不存在回 404", async () => {
    const own = await get("event_001", vendorOne);
    expect(own.status).toBe(200);
    await expect(own.json()).resolves.toEqual({ data: eventOne });

    const other = await get("event_001", vendorTwo);
    expect(other.status).toBe(403);
    expect((await other.json()).error.code).toBe("FORBIDDEN");
    expect((await get("event_001", student)).status).toBe(403);
    // 學生查不存在的場次也是 403，不透露場次是否存在
    expect((await get("missing", student)).status).toBe(403);
    expect((await get("event_001")).status).toBe(401);
    const missing = await get("missing", vendorOne);
    expect(missing.status).toBe(404);
    expect((await missing.json()).error.code).toBe("NOT_FOUND");
  });

  it("菜單改價改名、確認取餐後，統計仍是下單當時的 2 筆、3 份、240 元", async () => {
    await db.query("UPDATE menu_items SET name = '漲價餐盒', unit_price = 999 WHERE id = 'item_001'");
    await db.query("UPDATE orders SET status = 'collected', collected_at = now() WHERE id = 'order_002'");
    await expect(getEventReport(db, admin, "event_001")).resolves.toEqual(eventOne);
  });

  it("同一餐點改價後的新訂單另列一組，總計與單品加總一致", async () => {
    await db.query(`INSERT INTO orders (id, event_id, student_id, status, collected_at, total_amount, created_at)
      VALUES ('order_new', 'event_001', 'student_001', 'reserved', NULL, 999, now())`);
    await db.query(`INSERT INTO order_items (id, order_id, menu_item_id, item_name, unit_price, quantity)
      VALUES ('order_item_new', 'order_new', 'item_001', '漲價餐盒', 999, 1)`);
    const report = await getEventReport(db, admin, "event_001");
    expect(report).toMatchObject({ order_count: 3, portion_count: 4, total_amount: 1239 });
    expect(report.items).toEqual([
      ...eventOne.items,
      { menu_item_id: "item_001", item_name: "漲價餐盒", unit_price: 999, quantity: 1, total_amount: 999 },
    ]);
    expect(report.items.reduce((sum, item) => sum + item.total_amount, 0)).toBe(report.total_amount);
  });
});
