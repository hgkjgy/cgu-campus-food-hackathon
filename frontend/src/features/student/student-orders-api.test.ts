import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchEventMenu, fetchStudentOrders, groupStudentOrders, type StudentApiOrder } from "./student-orders-api";

const order = {
  id: "order_003",
  event_id: "event_001",
  student_id: "student_001",
  status: "reserved",
  collected_at: null,
  review_id: null,
  can_review: false,
  total_amount: 160,
  created_at: "2026-12-05T10:30:00+08:00",
  items: [{ menu_item_id: "item_001", item_name: "招牌餐盒", unit_price: 80, quantity: 2 }],
} satisfies StudentApiOrder;

describe("fetchStudentOrders", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("以登入 cookie 查詢訂單並解析 data", async () => {
    const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ data: [order] }), { status: 200 }));
    const signal = new AbortController().signal;

    await expect(fetchStudentOrders(signal)).resolves.toEqual([order]);
    expect(fetcher).toHaveBeenCalledWith("/api/orders", expect.objectContaining({
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal,
    }));
  });

  it("保留後端錯誤碼與訊息", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ error: { code: "UNAUTHENTICATED", message: "請先登入。" } }), { status: 401 }));

    await expect(fetchStudentOrders(new AbortController().signal)).rejects.toMatchObject({
      name: "StudentOrdersApiError",
      status: 401,
      code: "UNAUTHENTICATED",
      message: "請先登入。",
    });
  });

  it("把空的回應清單視為成功", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ data: [] }));

    await expect(fetchStudentOrders(new AbortController().signal)).resolves.toEqual([]);
  });

  it("保留非 JSON 錯誤回應的 HTTP 狀態", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("Not found", { status: 404 }));

    await expect(fetchStudentOrders(new AbortController().signal)).rejects.toMatchObject({ status: 404 });
  });

  it("拒絕不符合訂單回應契約的資料", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ data: [{ ...order, total_amount: "160" }] }), { status: 200 }));

    await expect(fetchStudentOrders(new AbortController().signal)).rejects.toMatchObject({ code: "INVALID_RESPONSE", status: 200 });
  });
});

describe("fetchEventMenu", () => {
  afterEach(() => vi.restoreAllMocks());

  it("依場次查詢正式菜單並解析清單", async () => {
    const item = {
      id: "item_001", vendor_id: "vendor_001", name: "招牌餐盒", unit_price: 80,
      description: "香酥切片雞排，搭配季節時蔬。", photo_url: "/images/student/signature-bento.webp",
    };
    const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ data: [item] }));
    const signal = new AbortController().signal;

    await expect(fetchEventMenu("event/001", signal)).resolves.toEqual([item]);
    expect(fetcher).toHaveBeenCalledWith("/api/menu-items?event_id=event%2F001", expect.objectContaining({
      credentials: "same-origin",
      cache: "no-store",
      signal,
    }));
  });

  it("保留菜單端點的權限錯誤", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(
      { error: { code: "FORBIDDEN", message: "沒有權限。" } }, { status: 403 },
    ));

    await expect(fetchEventMenu("event_001", new AbortController().signal)).rejects.toMatchObject({
      status: 403,
      message: "沒有權限。",
    });
  });

  it("接受尚未上架任何餐點的空菜單", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ data: [] }));

    await expect(fetchEventMenu("event_001", new AbortController().signal)).resolves.toEqual([]);
  });
});

describe("groupStudentOrders", () => {
  it("用臺北週一零點區分本週與歷史，往期保留待取餐", () => {
    const sunday = { ...order, id: "order_sunday", created_at: "2026-11-29T15:59:59Z" };
    const monday = { ...order, id: "order_monday", created_at: "2026-11-29T16:00:00Z" };
    const older = { ...order, id: "order_older", created_at: "2026-11-21T12:00:00+08:00" };

    expect(groupStudentOrders([older, sunday, order, monday], new Date("2026-12-05T12:00:00+08:00"))).toEqual({
      weekStart: "2026-11-30",
      currentOrders: [order, monday],
      pastOrderWeeks: [["2026-11-23", [sunday]], ["2026-11-16", [older]]],
    });
  });

  it("以實際時間排序不同時區格式的訂單", () => {
    const earlier = { ...order, id: "earlier", created_at: "2026-12-05T09:00:00+08:00" };
    const later = { ...order, id: "later", created_at: "2026-12-05T02:00:00Z" };

    expect(groupStudentOrders([earlier, later], new Date("2026-12-05T12:00:00+08:00")).currentOrders).toEqual([later, earlier]);
  });
});
