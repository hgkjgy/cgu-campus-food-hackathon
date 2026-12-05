import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "../../app/api/orders/route";
import { PATCH } from "../../app/api/orders/[id]/pickup/route";
import { listStudentOrderPickups } from "../features/orders/orders";
import { createTestDb } from "../shared/db/testing";
import { getDb, type Db } from "../shared/db/client";

vi.mock("../shared/db/client", async importOriginal => ({
  ...await importOriginal<typeof import("../shared/db/client")>(),
  getDb: vi.fn(),
}));

const studentOne = "student_order_test_session=student_session_001";
const studentTwo = "student_order_test_session=student_session_002";
const admin = "student_order_test_session=admin_session_001";
const vendorOne = "vendor_session=vendor_session_001";
const vendorTwo = "vendor_session=vendor_session_002";
const reservation = { event_id: "event_001", items: [{ menu_item_id: "item_001", quantity: 2 }] };
const firstEventStaffOrders = ["order_002", "order_001"].map(id => ({ id, can_review: false }));
const allStaffOrders = [
  "order_005", "order_004", "order_003", "order_002", "order_001", "order_006",
  "order_007", "order_008", "order_009", "order_010", "order_011", "order_012",
].map(id => ({ id, can_review: false }));
// student_002 另一筆不相干的訂單（event_003），取餐流程不應動到它。
const studentTwoOtherOrder = {
  id: "order_004", event_id: "event_003", student_id: "student_002", status: "reserved",
  collected_at: null, total_amount: 240, created_at: "2026-12-05T11:10:00+08:00",
  review_id: null, can_review: false,
  items: [{ menu_item_id: "item_001", item_name: "招牌餐盒", unit_price: 80, quantity: 3 }],
};
let db: Db;

function get(cookie = "", query = "") {
  return GET(new NextRequest("http://localhost/api/orders" + query, { headers: { cookie } }));
}

function post(cookie: string, body: unknown = reservation) {
  return POST(new NextRequest("http://localhost/api/orders", {
    method: "POST",
    headers: { cookie, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }));
}

function pickup(cookie: string, id = "order_002", body: unknown = {}) {
  return PATCH(new NextRequest(`http://localhost/api/orders/${id}/pickup`, {
    method: "PATCH",
    headers: { cookie, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }), { params: Promise.resolve({ id }) });
}

function setOrderTime(time = "2026-12-05T10:30:00+08:00") {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(time));
}

describe("order routes", () => {
  beforeAll(async () => {
    db = await createTestDb({ seed: true });
    vi.mocked(getDb).mockResolvedValue(db);
  });

  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("STUDENT_ORDERS_API_ENABLED", "1");
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  afterAll(async () => {
    await db?.close();
  });

  it("requires a recognized session and rejects local test sessions in production", async () => {
    expect((await get()).status).toBe(401);
    expect((await get("vendor_session=constructor")).status).toBe(401);
    expect((await post("")).status).toBe(401);
    vi.stubEnv("NODE_ENV", "production");
    expect((await get(studentOne)).status).toBe(401);
    expect((await post(studentOne)).status).toBe(401);
    expect((await pickup(vendorOne)).status).toBe(401);
  });

  it("returns only the logged-in student's order and preserves its snapshots", async () => {
    const response = await get(studentOne, "?student_id=student_002");
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    await expect(response.json()).resolves.toMatchObject({
      data: [
        { id: "order_005", student_id: "student_001" },
        { id: "order_003", student_id: "student_001" },
        {
          id: "order_001", student_id: "student_001", review_id: "review_001", can_review: false,
          items: [{ menu_item_id: "item_001", item_name: "招牌餐盒", unit_price: 80, quantity: 1 }],
        },
        {
          id: "order_006", student_id: "student_001", event_id: "event_009", status: "reserved", total_amount: 180,
          review_id: null, can_review: false,
          items: [
            { menu_item_id: "item_001", item_name: "招牌餐盒", unit_price: 80, quantity: 1 },
            { menu_item_id: "item_002", item_name: "特製餐盒", unit_price: 100, quantity: 1 },
          ],
        },
        {
          id: "order_007", student_id: "student_001", event_id: "event_010", status: "reserved", total_amount: 180,
          review_id: null, can_review: false,
          items: [{ menu_item_id: "item_008", item_name: "青醬義大利麵", unit_price: 90, quantity: 2 }],
        },
        {
          id: "order_008", student_id: "student_001", event_id: "event_011", status: "collected", total_amount: 115,
          collected_at: "2026-12-04T11:48:00+08:00", review_id: null, can_review: true,
          items: [{ menu_item_id: "item_013", item_name: "炙烤鯖魚飯", unit_price: 115, quantity: 1 }],
        },
        {
          id: "order_009", student_id: "student_001", event_id: "event_008", status: "collected", total_amount: 90,
          collected_at: "2026-12-02T12:26:00+08:00", review_id: "review_002", can_review: false,
          items: [{ menu_item_id: "item_008", item_name: "青醬義大利麵", unit_price: 90, quantity: 1 }],
        },
        {
          id: "order_010", student_id: "student_001", event_id: "event_012", status: "reserved", total_amount: 85,
          created_at: "2026-11-29T18:10:00+08:00", collected_at: null, review_id: null, can_review: false,
          items: [{ menu_item_id: "item_018", item_name: "田園豆腐餐盒", unit_price: 85, quantity: 1 }],
        },
        {
          id: "order_011", student_id: "student_001", event_id: "event_007", status: "collected", total_amount: 80,
          collected_at: "2026-11-27T12:05:00+08:00", review_id: null, can_review: true,
          items: [{ menu_item_id: "item_001", item_name: "招牌餐盒", unit_price: 80, quantity: 1 }],
        },
        {
          id: "order_012", student_id: "student_001", event_id: "event_006", status: "collected", total_amount: 170,
          collected_at: "2026-11-20T12:10:00+08:00", review_id: null, can_review: true,
          items: [{ menu_item_id: "item_009", item_name: "番茄蔬菜麵", unit_price: 85, quantity: 2 }],
        },
      ],
    });
    await expect((await get(studentTwo, "?event_id=event_001")).json()).resolves.toMatchObject({
      data: [{ id: "order_002", student_id: "student_002", review_id: null, can_review: false }],
    });
    await expect((await get(studentTwo, "?event_id=missing")).json()).resolves.toEqual({ data: [] });
  });

  it("enforces vendor venue ownership and allows the admin to list any or all events", async () => {
    expect((await get(vendorOne)).status).toBe(400);
    expect((await get(vendorOne, "?event_id=missing")).status).toBe(404);
    expect((await get(vendorTwo, "?event_id=event_001")).status).toBe(403);
    const orders = { data: firstEventStaffOrders };
    await expect((await get(vendorOne, "?event_id=event_001")).json()).resolves.toMatchObject(orders);
    await expect((await get(admin)).json()).resolves.toMatchObject({ data: allStaffOrders });
    await expect((await get(admin, "?event_id=event_001")).json()).resolves.toMatchObject(orders);
    await expect((await get(admin, "?event_id=missing")).json()).resolves.toEqual({ data: [] });
  });

  it("allows only the owner of a collected, unreviewed order to review", async () => {
    await db.exec("UPDATE orders SET status = 'collected', collected_at = created_at WHERE id = 'order_002'");
    try {
      await expect((await get(studentTwo)).json()).resolves.toMatchObject({
        data: [
          { id: "order_004", can_review: false, review_id: null },
          { id: "order_002", can_review: true, review_id: null },
        ],
      });
      await expect((await get(vendorOne, "?event_id=event_001")).json()).resolves.toMatchObject({ data: firstEventStaffOrders });
      await expect((await get(admin)).json()).resolves.toMatchObject({ data: allStaffOrders });
    } finally {
      await db.exec("UPDATE orders SET status = 'reserved', collected_at = NULL WHERE id = 'order_002'");
    }
  });

  it("reads the student's pickup location and time from the current event data", async () => {
    await expect(listStudentOrderPickups(db, "no_student_orders")).resolves.toEqual([]);
    const pickup = {
      event_id: "event_001", service_date: "2026-12-05", slot: "lunch",
      location_name: "明德樓", start_time: "11:00", end_time: "14:00",
    };
    const otherPickups = [
      { event_id: "event_002", service_date: "2026-12-05", slot: "dinner", location_name: "蘊德樓", start_time: "17:00", end_time: "20:00" },
      { event_id: "event_004", service_date: "2026-12-12", slot: "dinner", location_name: "管院", start_time: "17:00", end_time: "20:00" },
    ];
    const lunchHours = { slot: "lunch", start_time: "11:00" };
    // 學生端展示訂單的場次；午餐場次的結束時間跟著 slots 走，event_012 的場地名稱跟著 location_001 走
    const demoPickups = (lunchEnd: string, firstLocation: string) => [
      { event_id: "event_006", service_date: "2026-11-20", location_name: "管院", ...lunchHours, end_time: lunchEnd },
      { event_id: "event_007", service_date: "2026-11-27", location_name: "工院", ...lunchHours, end_time: lunchEnd },
      { event_id: "event_008", service_date: "2026-12-02", location_name: "管院", ...lunchHours, end_time: lunchEnd },
      { event_id: "event_009", service_date: "2026-12-04", location_name: "工院", ...lunchHours, end_time: lunchEnd },
      { event_id: "event_010", service_date: "2026-12-04", location_name: "管院", ...lunchHours, end_time: lunchEnd },
      { event_id: "event_011", service_date: "2026-12-04", location_name: "蘊德樓", ...lunchHours, end_time: lunchEnd },
      { event_id: "event_012", service_date: "2026-12-04", slot: "dinner", location_name: firstLocation, start_time: "17:00", end_time: "20:00" },
    ];
    async function studentPickups() {
      return (await listStudentOrderPickups(db, "student_001"))
        .sort((left, right) => left.event_id.localeCompare(right.event_id));
    }
    await expect(studentPickups()).resolves.toEqual([pickup, ...otherPickups, ...demoPickups("14:00", "明德樓")]);
    await db.exec(`
      UPDATE slots SET end_time = '13:00' WHERE id = 'lunch';
      UPDATE locations SET name = '工院測試場地' WHERE id = 'location_001';
    `);
    try {
      await expect(studentPickups()).resolves.toEqual([
        { ...pickup, location_name: "工院測試場地", end_time: "13:00" },
        ...otherPickups,
        ...demoPickups("13:00", "工院測試場地"),
      ]);
    } finally {
      await db.exec(`
        UPDATE slots SET end_time = '14:00' WHERE id = 'lunch';
        UPDATE locations SET name = '明德樓' WHERE id = 'location_001';
      `);
    }
  });

  it("saves a reservation and its snapshots at the server price and returns it from both roles", async () => {
    setOrderTime("2026-12-05T13:59:59.999+08:00");
    const response = await post(studentOne);
    expect(response.status).toBe(201);
    const result = await response.json();
    expect(result).toMatchObject({
      data: {
        student_id: "student_001", event_id: "event_001", status: "reserved",
        collected_at: null, total_amount: 160, can_review: false, review_id: null,
        items: [{ menu_item_id: "item_001", item_name: "招牌餐盒", unit_price: 80, quantity: 2 }],
      },
    });

    await db.exec("UPDATE menu_items SET name = '新餐點名稱', unit_price = 90 WHERE id = 'item_001'");
    try {
      for (const cookie of [studentOne, vendorOne]) {
        const reloaded = await (await get(cookie, "?event_id=event_001")).json();
        expect(reloaded.data).toContainEqual(result.data);
      }
      const otherStudent = await (await get(studentTwo)).json();
      expect(otherStudent.data).not.toContainEqual(result.data);
    } finally {
      await db.exec("UPDATE menu_items SET name = '招牌餐盒', unit_price = 80 WHERE id = 'item_001'");
    }
  });

  it("rejects invalid payloads, other vendors' menu items and unexpected client-controlled prices", async () => {
    setOrderTime();
    expect((await post(vendorOne)).status).toBe(403);
    expect((await post(admin)).status).toBe(403);
    expect((await post(studentOne, { ...reservation, event_id: "missing" })).status).toBe(404);
    const originalCount = await db.query("SELECT count(*)::int AS count FROM orders");
    const invalid = [
      { ...reservation, items: [] },
      { ...reservation, items: [{ menu_item_id: "item_001", quantity: 0 }] },
      { ...reservation, items: [{ menu_item_id: "item_001", quantity: 1.5 }] },
      { ...reservation, items: [{ menu_item_id: "item_001", quantity: 2_147_483_647 }] },
      { ...reservation, items: [...reservation.items, ...reservation.items] },
      { ...reservation, items: [{ menu_item_id: "item_003", quantity: 1 }] },
      { ...reservation, items: [{ ...reservation.items[0], unit_price: 1 }] },
      { ...reservation, student_id: "student_002", total_amount: 1 },
    ];
    for (const body of invalid) {
      const response = await post(studentOne, body);
      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toMatchObject({ error: { code: "VALIDATION_ERROR" } });
    }
    expect((await db.query("SELECT count(*)::int AS count FROM orders")).rows).toEqual(originalCount.rows);
  });

  it.each(["2026-12-05T06:00:00Z", "2026-12-05T14:00:01+08:00", "2026-12-06T01:00:00+08:00"])(
    "rejects reservations at or after closing time (%s)",
    async (time) => {
      setOrderTime(time);
      const response = await post(studentOne);
      expect(response.status).toBe(409);
      await expect(response.json()).resolves.toMatchObject({ error: { code: "ORDERING_CLOSED" } });
    },
  );

  it("rolls back the order if its detail insert fails", async () => {
    setOrderTime();
    const before = await db.query("SELECT count(*)::int AS count FROM orders");
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    await db.exec("ALTER TABLE order_items ADD CONSTRAINT reject_test_quantity CHECK (quantity <> 4)");
    try {
      expect((await post(studentOne, { ...reservation, items: [{ menu_item_id: "item_001", quantity: 4 }] })).status).toBe(500);
      expect((await db.query("SELECT count(*)::int AS count FROM orders")).rows).toEqual(before.rows);
    } finally {
      await db.exec("ALTER TABLE order_items DROP CONSTRAINT reject_test_quantity");
      errorLog.mockRestore();
    }
  });

  it("requires an authenticated vendor that owns the order's event", async () => {
    setOrderTime("2026-12-05T11:15:00+08:00");
    expect((await pickup("")).status).toBe(401);
    for (const cookie of [studentTwo, admin, vendorTwo]) {
      const response = await pickup(cookie);
      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toMatchObject({ error: { code: "FORBIDDEN" } });
    }
    expect((await pickup(vendorOne, "missing")).status).toBe(404);
    await expect((await get(studentTwo)).json()).resolves.toMatchObject({
      data: [studentTwoOtherOrder, { id: "order_002", status: "reserved", collected_at: null, can_review: false }],
    });
  });

  it("rejects client-supplied pickup data", async () => {
    setOrderTime("2026-12-05T11:15:00+08:00");
    for (const body of [null, [], { collected_at: "2026-12-05T11:00:00+08:00" }, { status: "collected" }]) {
      const response = await pickup(vendorOne, "order_002", body);
      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toMatchObject({ error: { code: "VALIDATION_ERROR" } });
    }
    await expect((await get(studentTwo)).json()).resolves.toMatchObject({
      data: [studentTwoOtherOrder, { id: "order_002", status: "reserved", collected_at: null, can_review: false }],
    });
  });

  it("opens pickup at the Taipei start time and returns the saved order to both roles", async () => {
    setOrderTime("2026-12-05T02:59:59.999Z");
    const early = await pickup(vendorOne);
    expect(early.status).toBe(409);
    await expect(early.json()).resolves.toMatchObject({ error: { code: "PICKUP_NOT_STARTED" } });

    try {
      setOrderTime("2026-12-05T03:00:00Z");
      const response = await pickup(vendorOne);
      expect(response.status).toBe(200);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      const { data } = await response.json();
      expect(data).toEqual({
        id: "order_002", event_id: "event_001", student_id: "student_002", status: "collected",
        collected_at: "2026-12-05T11:00:00+08:00", total_amount: 160, created_at: "2026-12-05T10:05:00+08:00",
        review_id: null, can_review: false,
        items: [{ menu_item_id: "item_001", item_name: "招牌餐盒", unit_price: 80, quantity: 2 }],
      });
      const vendorOrders = await (await get(vendorOne, "?event_id=event_001")).json();
      expect(vendorOrders.data).toContainEqual(data);
      await expect((await get(studentTwo)).json()).resolves.toEqual({
        data: [studentTwoOtherOrder, { ...data, can_review: true }],
      });
    } finally {
      await db.exec("UPDATE orders SET status = 'reserved', collected_at = NULL WHERE id = 'order_002'");
    }
  });

  it("allows one concurrent pickup and keeps the original time on retries", async () => {
    setOrderTime("2026-12-05T11:05:00+08:00");
    try {
      const responses = await Promise.all([pickup(vendorOne), pickup(vendorOne)]);
      expect(responses.map(response => response.status).sort()).toEqual([200, 409]);
      await expect(responses.find(response => response.status === 409)?.json()).resolves.toMatchObject({
        error: { code: "INVALID_ORDER_STATUS" },
      });

      setOrderTime("2026-12-05T11:10:00+08:00");
      const retry = await pickup(vendorOne);
      expect(retry.status).toBe(409);
      await expect(retry.json()).resolves.toMatchObject({ error: { code: "INVALID_ORDER_STATUS" } });
      await expect((await get(studentTwo)).json()).resolves.toMatchObject({
        data: [
          studentTwoOtherOrder,
          { id: "order_002", status: "collected", collected_at: "2026-12-05T11:05:00+08:00", can_review: true },
        ],
      });
    } finally {
      await db.exec("UPDATE orders SET status = 'reserved', collected_at = NULL WHERE id = 'order_002'");
    }
  });
});
