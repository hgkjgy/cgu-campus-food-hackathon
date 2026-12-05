import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listStudentOrderCards } from "../features/orders/orders";
import { pickupNumber, pickupStage } from "../features/orders/pickup-stage";
import type { Db } from "../shared/db/client";
import { createTestDb } from "../shared/db/testing";

const studentOne = { id: "student_001", role: "student" } as const;
const studentTwo = { id: "student_002", role: "student" } as const;
// 範例資料的 event_001 是 12/5 午餐 11:00 開始、event_002 是同日晚餐 17:00 開始。
const lunchStart = new Date("2026-12-05T11:00:00+08:00");
const morning = new Date("2026-12-05T10:00:00+08:00");

describe("pickupStage", () => {
  it("moves from accepted to preparing exactly 30 minutes before the event starts", () => {
    expect(pickupStage("reserved", lunchStart, new Date("2026-12-05T10:29:59.999+08:00"))).toBe("accepted");
    expect(pickupStage("reserved", lunchStart, new Date("2026-12-05T10:30:00+08:00"))).toBe("preparing");
    expect(pickupStage("reserved", lunchStart, new Date("2026-12-05T10:59:59.999+08:00"))).toBe("preparing");
  });

  it("is ready from the moment the event starts, also after it has ended", () => {
    expect(pickupStage("reserved", lunchStart, lunchStart)).toBe("ready");
    expect(pickupStage("reserved", lunchStart, new Date("2026-12-09T09:00:00+08:00"))).toBe("ready");
  });

  it("ignores the clock once the order is collected", () => {
    expect(pickupStage("collected", lunchStart, new Date("2026-12-01T00:00:00+08:00"))).toBe("collected");
    expect(pickupStage("collected", lunchStart, new Date("2026-12-31T00:00:00+08:00"))).toBe("collected");
  });
});

describe("pickupNumber", () => {
  it("prefixes the slot letter and pads the sequence to three digits", () => {
    expect(pickupNumber("lunch", 27)).toBe("A027");
    expect(pickupNumber("dinner", 3)).toBe("B003");
  });
});

describe("listStudentOrderCards", () => {
  let db: Db;

  beforeAll(async () => {
    db = await createTestDb({ seed: true });
  });

  afterAll(async () => {
    await db.close();
  });

  it("builds every card field for the student's own orders from the database", async () => {
    await expect(listStudentOrderCards(db, studentOne, morning)).resolves.toEqual([
      {
        order_id: "order_005", event_id: "event_004", vendor_name: "測試餐車乙", location_name: "管院",
        service_date: "2026-12-12", slot: "dinner", start_time: "17:00", end_time: "20:00",
        pickup_number: "B001", stage: "accepted", review: null,
      },
      {
        order_id: "order_003", event_id: "event_002", vendor_name: "測試餐車甲", location_name: "蘊德樓",
        service_date: "2026-12-05", slot: "dinner", start_time: "17:00", end_time: "20:00",
        pickup_number: "B001", stage: "accepted", review: null,
      },
      {
        order_id: "order_001", event_id: "event_001", vendor_name: "測試餐車甲", location_name: "明德樓",
        service_date: "2026-12-05", slot: "lunch", start_time: "11:00", end_time: "14:00",
        pickup_number: "A001", stage: "collected", review: { rating: 5, comment: "取餐很順利，餐點份量剛好。" },
      },
      {
        order_id: "order_006", event_id: "event_009", vendor_name: "測試餐車甲", location_name: "工院",
        service_date: "2026-12-04", slot: "lunch", start_time: "11:00", end_time: "14:00",
        pickup_number: "A001", stage: "ready", review: null,
      },
      {
        order_id: "order_007", event_id: "event_010", vendor_name: "羅勒義麵號", location_name: "管院",
        service_date: "2026-12-04", slot: "lunch", start_time: "11:00", end_time: "14:00",
        pickup_number: "A001", stage: "ready", review: null,
      },
      {
        order_id: "order_008", event_id: "event_011", vendor_name: "炭火街角", location_name: "蘊德樓",
        service_date: "2026-12-04", slot: "lunch", start_time: "11:00", end_time: "14:00",
        pickup_number: "A001", stage: "collected", review: null,
      },
      {
        order_id: "order_009", event_id: "event_008", vendor_name: "羅勒義麵號", location_name: "管院",
        service_date: "2026-12-02", slot: "lunch", start_time: "11:00", end_time: "14:00",
        pickup_number: "A001", stage: "collected", review: { rating: 5, comment: "取餐很快，青醬香氣很足。" },
      },
      {
        order_id: "order_010", event_id: "event_012", vendor_name: "小田園蔬食車", location_name: "明德樓",
        service_date: "2026-12-04", slot: "dinner", start_time: "17:00", end_time: "20:00",
        pickup_number: "B001", stage: "ready", review: null,
      },
      {
        order_id: "order_011", event_id: "event_007", vendor_name: "測試餐車甲", location_name: "工院",
        service_date: "2026-11-27", slot: "lunch", start_time: "11:00", end_time: "14:00",
        pickup_number: "A001", stage: "collected", review: { rating: 4, comment: "取餐動線很清楚，餐盒份量剛好。" },
      },
      {
        order_id: "order_012", event_id: "event_006", vendor_name: "羅勒義麵號", location_name: "管院",
        service_date: "2026-11-20", slot: "lunch", start_time: "11:00", end_time: "14:00",
        pickup_number: "A001", stage: "collected", review: null,
      },
    ]);
  });

  it("derives the stage of reserved orders from Taipei time against the event start", async () => {
    async function stages(now: string) {
      const cards = await listStudentOrderCards(db, studentOne, new Date(now));
      return Object.fromEntries(cards.map(card => [card.order_id, card.stage]));
    }
    await expect(stages("2026-12-05T16:30:00+08:00")).resolves.toEqual({
      order_005: "accepted", order_003: "preparing", order_001: "collected",
      order_006: "ready", order_007: "ready", order_008: "collected", order_009: "collected",
      order_010: "ready", order_011: "collected", order_012: "collected",
    });
    await expect(stages("2026-12-05T17:00:00+08:00")).resolves.toEqual({
      order_005: "accepted", order_003: "ready", order_001: "collected",
      order_006: "ready", order_007: "ready", order_008: "collected", order_009: "collected",
      order_010: "ready", order_011: "collected", order_012: "collected",
    });
  });

  it("numbers an order by its place among every student's orders of the event", async () => {
    // order_002 是 event_001 的第二筆（第一筆是 student_001 的 order_001）。
    const cards = await listStudentOrderCards(db, studentTwo, morning);
    expect(cards.map(card => [card.order_id, card.pickup_number])).toEqual([
      ["order_004", "A001"], ["order_002", "A002"],
    ]);
    await expect(listStudentOrderCards(db, studentTwo, morning)).resolves.toEqual(cards);
  });

  it("never gives one student another student's orders, numbers or reviews", async () => {
    const ownIds = (await listStudentOrderCards(db, studentOne, morning)).map(card => card.order_id);
    const others = await listStudentOrderCards(db, studentTwo, morning);
    expect(ownIds).toEqual([
      "order_005", "order_003", "order_001", "order_006", "order_007",
      "order_008", "order_009", "order_010", "order_011", "order_012",
    ]);
    expect(others.map(card => card.order_id)).toEqual(["order_004", "order_002"]);
    expect(others.some(card => ownIds.includes(card.order_id))).toBe(false);
    expect(others.every(card => card.review === null)).toBe(true);
  });

  it("returns nothing for visitors, vendors, admins and students without orders", async () => {
    await expect(listStudentOrderCards(db, null, morning)).resolves.toEqual([]);
    await expect(listStudentOrderCards(db, { id: "vendor_user_001", role: "vendor" }, morning)).resolves.toEqual([]);
    await expect(listStudentOrderCards(db, { id: "admin_001", role: "admin" }, morning)).resolves.toEqual([]);
    await expect(listStudentOrderCards(db, { id: "no_student_orders", role: "student" }, morning)).resolves.toEqual([]);
  });

  it("reads the pickup location and time from the current event data", async () => {
    await db.exec(`
      UPDATE slots SET end_time = '13:00' WHERE id = 'lunch';
      UPDATE locations SET name = '工院測試場地' WHERE id = 'location_001';
    `);
    try {
      const cards = await listStudentOrderCards(db, studentOne, morning);
      expect(cards.find(card => card.order_id === "order_001")).toMatchObject({
        location_name: "工院測試場地", start_time: "11:00", end_time: "13:00",
      });
    } finally {
      await db.exec(`
        UPDATE slots SET end_time = '14:00' WHERE id = 'lunch';
        UPDATE locations SET name = '明德樓' WHERE id = 'location_001';
      `);
    }
  });
});
