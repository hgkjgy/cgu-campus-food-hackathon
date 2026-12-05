import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as GET_ORDERS, POST as ORDER } from "../../app/api/orders/route";
import { PATCH as PICKUP } from "../../app/api/orders/[id]/pickup/route";
import { GET as GET_REVIEWS, POST as REVIEW } from "../../app/api/reviews/route";
import { getDb, type Db } from "../shared/db/client";
import { createTestDb } from "../shared/db/testing";

vi.mock("../shared/db/client", async importOriginal => ({
  ...await importOriginal<typeof import("../shared/db/client")>(), getDb: vi.fn(),
}));

const student = "student_order_test_session=student_session_001";
const otherStudent = "student_order_test_session=student_session_002";
const vendor = "vendor_session=vendor_session_001";
const otherVendor = "vendor_session=vendor_session_002";
const request = (path: string, cookie: string, method = "GET", data?: unknown) => new NextRequest("http://localhost/api/" + path, {
  method, headers: { cookie, "Content-Type": "application/json" }, body: JSON.stringify(data),
});
const review = (orderId: string, cookie = student, input = {}) => REVIEW(request("reviews", cookie, "POST", {
  order_id: orderId, rating: 4, comment: "餐點好吃", ...input,
}));
const pickup = (orderId: string, cookie: string) => PICKUP(request(`orders/${orderId}/pickup`, cookie, "PATCH", {}),
  { params: Promise.resolve({ id: orderId }) });

describe("訂單、取餐與評論流程", () => {
  let db: Db;
  beforeAll(async () => {
    db = await createTestDb({ seed: true });
    vi.mocked(getDb).mockResolvedValue(db);
  });
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("STUDENT_ORDERS_API_ENABLED", "1");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-05T11:20:00+08:00"));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });
  afterAll(async () => { await db?.close(); });

  it("公開評論使用廠商彙總，拒絕越權與無效評論", async () => {
    expect((await review("order_001", "")).status).toBe(401);
    expect((await review("order_001", vendor)).status).toBe(403);
    expect((await review("order_001", otherStudent)).status).toBe(403);
    expect((await review("missing")).status).toBe(404);
    expect((await review("order_001", student, { rating: 6 })).status).toBe(400);
    expect((await review("order_001", student, { comment: "字".repeat(301) })).status).toBe(400);
    expect((await review("order_001", student, { vendor_id: "vendor_002" })).status).toBe(400);
    const alreadyReviewed = await review("order_001");
    expect(alreadyReviewed.status).toBe(409);
    expect((await alreadyReviewed.json()).error.code).toBe("REVIEW_ALREADY_EXISTS");
    expect((await GET_REVIEWS(request("reviews?vendor_id=vendor_001", ""))).status).toBe(401);
    const empty = await GET_REVIEWS(request("reviews?vendor_id=vendor_002", student));
    await expect(empty.json()).resolves.toEqual({ data: {
      vendor_id: "vendor_002", review_count: 0, rating_average: null, items: [],
    } });
  });

  it("建立新訂單，兩端查詢同一單，取餐後只保存一次評論並更新平均星等", async () => {
    const response = await ORDER(request("orders", student, "POST", {
      event_id: "event_001", items: [{ menu_item_id: "item_001", quantity: 2 }],
    }));
    expect(response.status).toBe(201);
    const { data: order } = await response.json();
    expect(order).toMatchObject({ status: "reserved", total_amount: 160, can_review: false });
    for (const cookie of [student, vendor]) {
      const orders = await GET_ORDERS(request("orders?event_id=event_001", cookie));
      expect((await orders.json()).data).toContainEqual(order);
    }
    const premature = await review(order.id);
    expect(premature.status).toBe(409);
    expect((await premature.json()).error.code).toBe("REVIEW_NOT_ALLOWED");
    expect((await pickup(order.id, otherVendor)).status).toBe(403);
    expect((await pickup(order.id, vendor)).status).toBe(200);
    const collected = await GET_ORDERS(request("orders", student));
    expect((await collected.json()).data).toContainEqual(expect.objectContaining({
      id: order.id, status: "collected", can_review: true, total_amount: 160, items: order.items,
    }));

    const submissions = await Promise.all([review(order.id), review(order.id)]);
    expect(submissions.map(item => item.status).sort()).toEqual([201, 409]);
    const reviewed = await GET_ORDERS(request("orders", student));
    expect((await reviewed.json()).data).toContainEqual(expect.objectContaining({
      id: order.id, review_id: expect.any(String), can_review: false,
    }));
    const summary = await GET_REVIEWS(request("reviews?vendor_id=vendor_001", otherStudent));
    expect(summary.status).toBe(200);
    const { data } = await summary.json();
    expect(data).toMatchObject({ review_count: 2, rating_average: 4.5 });
    expect(data.items[0]).toEqual({ id: expect.any(String), rating: 4, comment: "餐點好吃", created_at: expect.any(String) });
  });
});
