import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../app/api/menu-items/route";
import { getDb, type Db } from "../shared/db/client";
import { createTestDb } from "../shared/db/testing";

vi.mock("../shared/db/client", async importOriginal => ({
  ...await importOriginal<typeof import("../shared/db/client")>(), getDb: vi.fn(),
}));

const student = "student_order_test_session=student_session_001";
const vendorTwo = "vendor_session=vendor_session_002";
function get(query: string, cookie = student) {
  return GET(new NextRequest("http://localhost/api/menu-items" + query, { headers: { cookie } }));
}

describe("GET /api/menu-items", () => {
  let db: Db;
  beforeAll(async () => {
    db = await createTestDb({ seed: true });
    vi.mocked(getDb).mockResolvedValue(db);
  });
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "development");
  });
  afterEach(() => vi.unstubAllEnvs());
  afterAll(async () => { await db?.close(); });

  it("讀取場次廠商的上架餐點，廠商也能查自己的菜單", async () => {
    const response = await get("?event_id=event_001");
    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data).toMatchObject([
      { id: "item_001", vendor_id: "vendor_001", name: "招牌餐盒", unit_price: 80 },
      { id: "item_002", vendor_id: "vendor_001" },
      { id: "item_005", vendor_id: "vendor_001", name: "薑汁豬肉餐盒", unit_price: 95 },
      { id: "item_006", vendor_id: "vendor_001", name: "味噌烤魚餐盒", unit_price: 110 },
      { id: "item_007", vendor_id: "vendor_001", name: "杏鮑菇蔬食餐盒", unit_price: 85 },
    ]);
    await expect((await get("", vendorTwo)).json()).resolves.toMatchObject({ data: [
      { id: "item_003", vendor_id: "vendor_002" }, { id: "item_004", vendor_id: "vendor_002" },
    ] });
  });

  it("拒絕匿名、缺少場次和未知場次", async () => {
    expect((await get("?event_id=event_001", "")).status).toBe(401);
    expect((await get("")).status).toBe(400);
    expect((await get("?event_id=missing")).status).toBe(404);
  });
});
