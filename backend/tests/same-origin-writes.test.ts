import { NextRequest } from "next/server";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { POST as uploadMenu } from "../../app/api/menu-imports/route";
import { PATCH as confirmPickup } from "../../app/api/orders/[id]/pickup/route";
import { POST as createOrder } from "../../app/api/orders/route";
import { PATCH as renameVendor } from "../../app/api/vendors/me/route";
import { createTestDb } from "../shared/db/testing";
import { getDb, type Db } from "../shared/db/client";

vi.mock("../shared/db/client", async importOriginal => ({
  ...await importOriginal<typeof import("../shared/db/client")>(),
  getDb: vi.fn(),
}));
vi.setConfig({ hookTimeout: 30_000 });

const student = "student_order_test_session=student_session_002";
const vendor = "vendor_session=vendor_session_001";
let db: Db;

beforeAll(async () => {
  db = await createTestDb({ seed: true });
  vi.mocked(getDb).mockResolvedValue(db);
});

afterAll(async () => { await db?.close(); });

function write(method: string, path: string, cookie: string, body: unknown, origin: string) {
  return new NextRequest("http://localhost" + path, {
    method,
    headers: { cookie, "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify(body),
  });
}

async function snapshot() {
  const { rows } = await db.query<Record<string, unknown>>(
    `SELECT (SELECT count(*)::int FROM orders) AS orders,
            (SELECT count(*)::int FROM menu_imports) AS imports,
            (SELECT status FROM orders WHERE id = 'order_002') AS order_status,
            (SELECT name FROM vendors WHERE id = 'vendor_001') AS vendor_name`,
  );
  return rows[0];
}

it("已登入者從別站送出的寫入請求一律回 403 CSRF_REJECTED，資料不變", async () => {
  const before = await snapshot();
  const evil = "http://evil.example";
  const form = new FormData();
  form.append("image", new File([new Uint8Array([1])], "menu.png", { type: "image/png" }));

  const responses = await Promise.all([
    createOrder(write("POST", "/api/orders", student,
      { event_id: "event_002", items: [{ menu_item_id: "item_001", quantity: 1 }] }, evil)),
    confirmPickup(write("PATCH", "/api/orders/order_002/pickup", vendor, {}, evil),
      { params: Promise.resolve({ id: "order_002" }) }),
    renameVendor(write("PATCH", "/api/vendors/me", vendor, { name: "別站改的名字" }, evil)),
    uploadMenu(new NextRequest("http://localhost/api/menu-imports", {
      method: "POST", headers: { cookie: vendor, Origin: evil }, body: form,
    })),
  ]);

  for (const response of responses) {
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: { code: "CSRF_REJECTED" } });
  }
  expect(await snapshot()).toEqual(before);
});

it("同源的寫入請求不會被來源檢查擋下", async () => {
  const response = await renameVendor(write("PATCH", "/api/vendors/me", vendor, { name: "   " }, "http://localhost"));
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
});
