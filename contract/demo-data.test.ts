import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { demoDataSchema } from "./index";

const raw: unknown = JSON.parse(
  readFileSync(new URL("../data/demo-data.json", import.meta.url), "utf-8"),
);
const data = demoDataSchema.parse(raw);

function duplicates(values: string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) !== index);
}

describe("data/demo-data.json", () => {
  it("整檔符合 demo_data 契約", () => {
    expect(demoDataSchema.safeParse(raw).success).toBe(true);
  });

  it("由訂單算出 2 筆、3 份、240 元並等於 expected_reports", () => {
    const eventId = "event_001";
    const orders = data.orders.filter((order) => order.event_id === eventId);
    const orderIds = new Set(orders.map((order) => order.id));
    const items = data.order_items.filter((item) => orderIds.has(item.order_id));
    const portions = items.reduce((sum, item) => sum + item.quantity, 0);
    const amount = items.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);

    expect(orders.length).toBe(2);
    expect(portions).toBe(3);
    expect(amount).toBe(240);

    // 分組鍵見 docs/api-contract.md:236：menu_item_id + item_name + unit_price
    const groups = new Map<
      string,
      { menu_item_id: string; item_name: string; unit_price: number; quantity: number }
    >();
    for (const item of items) {
      const key = JSON.stringify([item.menu_item_id, item.item_name, item.unit_price]);
      const entry = groups.get(key) ?? {
        menu_item_id: item.menu_item_id,
        item_name: item.item_name,
        unit_price: item.unit_price,
        quantity: 0,
      };
      entry.quantity += item.quantity;
      groups.set(key, entry);
    }
    const report = {
      event_id: eventId,
      order_count: orders.length,
      portion_count: portions,
      total_amount: amount,
      items: [...groups.values()].map((entry) => ({
        ...entry,
        total_amount: entry.unit_price * entry.quantity,
      })),
    };
    expect(data.expected_reports.find((entry) => entry.event_id === eventId)).toEqual(report);
  });

  it("提供同日不同時段、跨日和無訂單場次的展示資料", () => {
    const orderEventIds = new Set(data.orders.map((order) => order.event_id));
    for (const vendor of data.vendors) {
      expect(data.events.some((event) => event.vendor_id === vendor.id && orderEventIds.has(event.id))).toBe(true);
    }
    const vendorEvents = data.events.filter((event) => event.vendor_id === "vendor_001" && orderEventIds.has(event.id));
    expect(new Set(vendorEvents.map((event) => event.service_date)).size).toBeGreaterThan(1);
    expect(new Set(vendorEvents.filter((event) => event.service_date === "2026-12-05").map((event) => event.slot)).size).toBe(2);
    expect(data.events.some((event) => !orderEventIds.has(event.id))).toBe(true);
  });

  it("每筆訂單 total_amount 等於明細加總", () => {
    for (const order of data.orders) {
      const sum = data.order_items
        .filter((item) => item.order_id === order.id)
        .reduce((acc, item) => acc + item.unit_price * item.quantity, 0);
      expect(order.total_amount, order.id).toBe(sum);
    }
  });

  it("由 wishes 算出的票數與排序等於 expected_wish_ranking", () => {
    const ranking = data.wish_categories
      .map((category) => ({
        category_id: category.id,
        vote_count: data.wishes.filter((wish) => wish.category_id === category.id).length,
      }))
      .sort(
        (a, b) =>
          b.vote_count - a.vote_count ||
          (a.category_id < b.category_id ? -1 : a.category_id > b.category_id ? 1 : 0),
      );
    expect(data.expected_wish_ranking).toEqual(ranking);
  });

  it("由 reviews 算出的評論摘要等於 expected_review_summaries", () => {
    const summaries = data.vendors.map((vendor) => {
      const ratings = data.reviews
        .filter((review) => {
          const order = data.orders.find((o) => o.id === review.order_id);
          const event = data.events.find((e) => e.id === order?.event_id);
          return event?.vendor_id === vendor.id;
        })
        .map((review) => review.rating);
      return {
        vendor_id: vendor.id,
        review_count: ratings.length,
        rating_average:
          ratings.length === 0
            ? null
            : ratings.reduce((a, b) => a + b, 0) / ratings.length,
      };
    });
    expect(data.expected_review_summaries).toEqual(summaries);
  });

  it("時段起訖：lunch 11:00–14:00、dinner 17:00–20:00", () => {
    expect(data.slots).toEqual([
      { id: "lunch", start_time: "11:00", end_time: "14:00" },
      { id: "dinner", start_time: "17:00", end_time: "20:00" },
    ]);
  });

  it("跨欄位一致：角色、場次與申請、菜單歸屬、取餐狀態、退回原因", () => {
    const byId = <T extends { id: string }>(rows: T[]) => new Map(rows.map((row) => [row.id, row]));
    const users = byId(data.users);
    const applications = byId(data.applications);
    const events = byId(data.events);
    const menuItems = byId(data.menu_items);
    const orders = byId(data.orders);

    for (const vendor of data.vendors) {
      expect(users.get(vendor.user_id)?.role, vendor.id).toBe("vendor");
    }

    for (const event of data.events) {
      const application = applications.get(event.application_id);
      expect(application?.status, event.id).toBe("approved");
      expect(
        {
          vendor_id: event.vendor_id,
          location_id: event.location_id,
          service_date: event.service_date,
          slot: event.slot,
        },
        event.id,
      ).toEqual({
        vendor_id: application?.vendor_id,
        location_id: application?.location_id,
        service_date: application?.service_date,
        slot: application?.slot,
      });
    }

    for (const item of data.order_items) {
      const order = orders.get(item.order_id);
      const event = events.get(order?.event_id ?? "");
      expect(menuItems.get(item.menu_item_id)?.vendor_id, item.id).toBe(event?.vendor_id);
    }

    for (const review of data.reviews) {
      expect(orders.get(review.order_id)?.status, review.id).toBe("collected");
    }

    for (const order of data.orders) {
      if (order.status === "reserved") expect(order.collected_at, order.id).toBeNull();
      else expect(order.collected_at, order.id).not.toBeNull();
    }

    for (const application of data.applications) {
      if (application.status === "rejected") {
        expect(application.reject_reason, application.id).not.toBeNull();
      } else {
        expect(application.reject_reason, application.id).toBeNull();
      }
    }
  });

  it("唯一限制：events、wishes、reviews 無重複", () => {
    expect(duplicates(data.events.map((e) => e.application_id))).toEqual([]);
    expect(
      duplicates(data.events.map((e) => `${e.location_id}|${e.service_date}|${e.slot}`)),
    ).toEqual([]);
    expect(
      duplicates(data.wishes.map((w) => `${w.student_id}|${w.category_id}`)),
    ).toEqual([]);
    expect(duplicates(data.reviews.map((r) => r.order_id))).toEqual([]);
  });

  it("所有外鍵指得到紀錄", () => {
    const ids = (rows: { id: string }[]) => new Set(rows.map((row) => row.id));
    const users = ids(data.users);
    const locations = ids(data.locations);
    const vendors = ids(data.vendors);
    const applications = ids(data.applications);
    const events = ids(data.events);
    const menuItems = ids(data.menu_items);
    const categories = ids(data.wish_categories);
    const orders = ids(data.orders);
    const students = new Set(data.users.filter((u) => u.role === "student").map((u) => u.id));

    const missing: string[] = [];
    const need = (label: string, set: Set<string>, value: string) => {
      if (!set.has(value)) missing.push(`${label}=${value}`);
    };

    for (const v of data.vendors) need("vendors.user_id", users, v.user_id);
    for (const a of data.applications) {
      need("applications.vendor_id", vendors, a.vendor_id);
      need("applications.location_id", locations, a.location_id);
    }
    for (const e of data.events) {
      need("events.application_id", applications, e.application_id);
      need("events.vendor_id", vendors, e.vendor_id);
      need("events.location_id", locations, e.location_id);
    }
    for (const m of data.menu_items) need("menu_items.vendor_id", vendors, m.vendor_id);
    for (const m of data.menu_imports) {
      need("menu_imports.vendor_id", vendors, m.vendor_id);
      for (const itemId of m.published_item_ids) {
        need("menu_imports.published_item_ids", menuItems, itemId);
      }
    }
    for (const w of data.wishes) {
      need("wishes.category_id", categories, w.category_id);
      need("wishes.student_id", students, w.student_id);
    }
    for (const o of data.orders) {
      need("orders.event_id", events, o.event_id);
      need("orders.student_id", students, o.student_id);
    }
    for (const i of data.order_items) {
      need("order_items.order_id", orders, i.order_id);
      need("order_items.menu_item_id", menuItems, i.menu_item_id);
    }
    for (const r of data.reviews) need("reviews.order_id", orders, r.order_id);
    for (const r of data.expected_reports) need("expected_reports.event_id", events, r.event_id);
    for (const r of data.expected_wish_ranking) {
      need("expected_wish_ranking.category_id", categories, r.category_id);
    }
    for (const r of data.expected_review_summaries) {
      need("expected_review_summaries.vendor_id", vendors, r.vendor_id);
    }

    expect(missing).toEqual([]);
  });
});
