import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { getVendorDemoData } from "../features/vendors/demo-workspace";
import { getDb, type Db } from "../shared/db/client";
import { createTestDb } from "../shared/db/testing";

vi.mock("../shared/db/client", async importOriginal => ({
  ...await importOriginal<typeof import("../shared/db/client")>(), getDb: vi.fn(),
}));

function loadWorkspace(session?: string) {
  const request = new NextRequest("http://localhost/vendor/applications", {
    headers: session ? { cookie: `vendor_session=${session}` } : {},
  });
  return getVendorDemoData(request);
}

describe("廠商展示資料", () => {
  let db: Db;
  beforeAll(async () => {
    db = await createTestDb({ seed: true });
    vi.mocked(getDb).mockResolvedValue(db);
  });
  afterAll(async () => { await db?.close(); });

  it("只提供登入廠商自己的場次、申請、邀請與訂單", async () => {
    const a = await loadWorkspace("vendor_session_001");
    const b = await loadWorkspace("vendor_session_002");
    expect(a?.events.map((event) => event.id)).toEqual(["event_007", "event_009", "event_001", "event_002", "event_003"]);
    expect(b?.events.map((event) => event.id)).toEqual(["event_004", "event_005"]);
    expect(a?.applications.map((application) => application.id)).not.toContain("application_002");
    expect(b?.applications.map((application) => application.id)).not.toContain("application_009");
    expect(a?.invitations.map((invitation) => invitation.id)).toEqual(["invite_001", "invite_002"]);
    expect(b?.invitations.map((invitation) => invitation.id)).toEqual(["invite_003", "invite_004"]);
    expect(a?.orders.map((order) => order.id)).toEqual(["order_004", "order_003", "order_002", "order_001", "order_006", "order_011"]);
    expect(b?.orders.map((order) => order.id)).toEqual(["order_005"]);
  });

  it("用已核准場次扣除空位，保留待審時段的其他空位", async () => {
    const workspace = await loadWorkspace("vendor_session_001");
    const slots = workspace?.calendar.find((day) => day.service_date === "2026-12-12")?.available_slots;
    expect(slots).not.toContainEqual(expect.objectContaining({ location_id: "location_004", slot: "dinner" }));
    expect(slots).toContainEqual(expect.objectContaining({ location_id: "location_004", slot: "lunch" }));
    expect(slots?.every((slot) => !("vendor_id" in slot))).toBe(true);

    const pending = workspace?.calendar.find((day) => day.service_date === "2026-12-07")?.available_slots;
    expect(pending).toContainEqual(expect.objectContaining({ location_id: "location_002", slot: "dinner" }));
    expect(workspace?.calendar.find((day) => day.service_date === "2026-12-04")?.available_slots).toEqual([]);
  });

  it("資料庫新增的申請、場次與訂單會出現在自家工作區並扣除空位", async () => {
    await db.exec(`
      INSERT INTO applications (id, vendor_id, location_id, service_date, slot, status)
        VALUES ('application_new', 'vendor_002', 'location_004', '2026-12-12', 'lunch', 'approved');
      INSERT INTO events (id, application_id, vendor_id, location_id, service_date, slot)
        VALUES ('event_new', 'application_new', 'vendor_002', 'location_004', '2026-12-12', 'lunch');
      INSERT INTO orders (id, event_id, student_id, status, total_amount, created_at)
        VALUES ('order_new', 'event_new', 'student_001', 'reserved', 120, '2026-12-06T10:00:00+08:00');
      INSERT INTO order_items (id, order_id, menu_item_id, item_name, unit_price, quantity)
        SELECT 'order_item_new', 'order_new', id, '新餐點', 60, 2 FROM menu_items WHERE vendor_id = 'vendor_002' LIMIT 1;
    `);
    const a = await loadWorkspace("vendor_session_001");
    const b = await loadWorkspace("vendor_session_002");
    expect(b?.events.map((event) => event.id)).toContain("event_new");
    expect(b?.applications.map((application) => application.id)).toContain("application_new");
    expect(b?.orders[0]).toMatchObject({
      id: "order_new", event_id: "event_new", status: "reserved", total_amount: 120,
      items: [{ item_name: "新餐點", unit_price: 60, quantity: 2 }],
    });
    expect(a?.events.map((event) => event.id)).not.toContain("event_new");
    expect(a?.applications.map((application) => application.id)).not.toContain("application_new");
    expect(a?.orders.map((order) => order.id)).not.toContain("order_new");
    const slots = a?.calendar.find((day) => day.service_date === "2026-12-12")?.available_slots;
    expect(slots).not.toContainEqual(expect.objectContaining({ location_id: "location_004", slot: "lunch" }));
  });

  it("匿名訪客和學生讀不到廠商資料", async () => {
    await expect(loadWorkspace()).resolves.toBeNull();
    await expect(loadWorkspace("student_session_001")).resolves.toBeNull();
  });
});
