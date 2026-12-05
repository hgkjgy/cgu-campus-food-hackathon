import { describe, expect, it } from "vitest";
import { z } from "zod";
import type { ZodType } from "zod";
import * as contract from "./index";
import {
  applicationSchema,
  applicationStatusSchema,
  draftItemSchema,
  eventSchema,
  expectedReportItemSchema,
  expectedReportSchema,
  expectedReviewSummarySchema,
  expectedWishRankingSchema,
  locationSchema,
  menuImportSchema,
  menuImportStatusSchema,
  menuItemSchema,
  orderItemSchema,
  orderSchema,
  orderStatusSchema,
  reviewSchema,
  slotDefinitionSchema,
  slotSchema,
  userRoleSchema,
  userSchema,
  vendorSchema,
  wishCategorySchema,
  wishSchema,
} from "./index";

type Path = (string | number)[];

interface EntityCase {
  name: string;
  schema: ZodType;
  valid: Record<string, unknown>;
  /** 巢狀物件的路徑，用來確認巢狀層也擋未知鍵 */
  nested?: Path[];
  ids?: Path[];
  names?: Path[];
  /** 正整數：金額、單價、份數 */
  positiveInts?: Path[];
  /** 非負整數：統計數字 */
  countInts?: Path[];
  dates?: Path[];
  timestamps?: Path[];
  enums?: [Path, unknown][];
  /** 本來就可為 null 的欄位：null 反例要排除，正向測試在「可為 null 的欄位」 */
  nullable?: Path[];
}

const entityCases: EntityCase[] = [
  {
    name: "user",
    schema: userSchema,
    valid: { id: "student_001", role: "student", name: "測試學生甲" },
    ids: [["id"]],
    names: [["name"]],
    enums: [[["role"], "teacher"]],
  },
  {
    name: "location",
    schema: locationSchema,
    valid: { id: "location_001", name: "測試餐車場地" },
    ids: [["id"]],
    names: [["name"]],
  },
  {
    name: "slot",
    schema: slotDefinitionSchema,
    valid: { id: "lunch", start_time: "11:00", end_time: "14:00" },
    enums: [[["id"], "breakfast"]],
  },
  {
    name: "vendor",
    schema: vendorSchema,
    valid: { id: "vendor_001", user_id: "vendor_user_001", name: "測試餐車甲" },
    ids: [["id"], ["user_id"]],
    names: [["name"]],
  },
  {
    name: "application",
    schema: applicationSchema,
    valid: {
      id: "application_001",
      vendor_id: "vendor_001",
      location_id: "location_001",
      service_date: "2026-12-05",
      slot: "lunch",
      status: "approved",
      reject_reason: null,
    },
    ids: [["id"], ["vendor_id"], ["location_id"]],
    dates: [["service_date"]],
    enums: [
      [["slot"], "breakfast"],
      [["status"], "cancelled"],
    ],
  },
  {
    name: "event",
    schema: eventSchema,
    valid: {
      id: "event_001",
      application_id: "application_001",
      vendor_id: "vendor_001",
      location_id: "location_001",
      service_date: "2026-12-05",
      slot: "lunch",
    },
    ids: [["id"], ["application_id"], ["vendor_id"], ["location_id"]],
    dates: [["service_date"]],
    enums: [[["slot"], "breakfast"]],
  },
  {
    name: "menu_item",
    schema: menuItemSchema,
    valid: { id: "item_001", vendor_id: "vendor_001", name: "招牌餐盒", unit_price: 80, description: null, photo_url: null },
    ids: [["id"], ["vendor_id"]],
    names: [["name"]],
    positiveInts: [["unit_price"]],
    nullable: [["description"], ["photo_url"]],
  },
  {
    name: "draft_item",
    schema: draftItemSchema,
    valid: { name: "招牌餐盒", unit_price: 80, warnings: [] },
    names: [["name"]],
    positiveInts: [["unit_price"]],
    nullable: [["unit_price"]],
  },
  {
    name: "menu_import",
    schema: menuImportSchema,
    valid: {
      id: "import_001",
      vendor_id: "vendor_001",
      status: "published",
      draft_items: [{ name: "招牌餐盒", unit_price: 80, warnings: [] }],
      published_item_ids: ["item_001"],
      created_at: "2026-12-04T09:00:00+08:00",
    },
    nested: [["draft_items", 0]],
    ids: [["id"], ["vendor_id"], ["published_item_ids", 0]],
    names: [["draft_items", 0, "name"]],
    positiveInts: [["draft_items", 0, "unit_price"]],
    nullable: [["draft_items", 0, "unit_price"]],
    timestamps: [["created_at"]],
    enums: [[["status"], "archived"]],
  },
  {
    name: "wish_category",
    schema: wishCategorySchema,
    valid: { id: "category_001", name: "便當" },
    ids: [["id"]],
    names: [["name"]],
  },
  {
    name: "wish",
    schema: wishSchema,
    valid: {
      id: "wish_001",
      category_id: "category_001",
      student_id: "student_001",
      created_at: "2026-12-05T09:10:00+08:00",
    },
    ids: [["id"], ["category_id"], ["student_id"]],
    timestamps: [["created_at"]],
  },
  {
    name: "order",
    schema: orderSchema,
    valid: {
      id: "order_001",
      event_id: "event_001",
      student_id: "student_001",
      status: "reserved",
      collected_at: null,
      total_amount: 80,
      created_at: "2026-12-05T10:00:00+08:00",
    },
    ids: [["id"], ["event_id"], ["student_id"]],
    positiveInts: [["total_amount"]],
    timestamps: [["created_at"], ["collected_at"]],
    nullable: [["collected_at"]],
    enums: [[["status"], "cancelled"]],
  },
  {
    name: "order_item",
    schema: orderItemSchema,
    valid: {
      id: "order_item_001",
      order_id: "order_001",
      menu_item_id: "item_001",
      item_name: "招牌餐盒",
      unit_price: 80,
      quantity: 1,
    },
    ids: [["id"], ["order_id"], ["menu_item_id"]],
    names: [["item_name"]],
    positiveInts: [["unit_price"], ["quantity"]],
  },
  {
    name: "review",
    schema: reviewSchema,
    valid: {
      id: "review_001",
      order_id: "order_001",
      rating: 5,
      comment: "好吃",
      created_at: "2026-12-05T11:10:00+08:00",
    },
    ids: [["id"], ["order_id"]],
    timestamps: [["created_at"]],
  },
  {
    name: "expected_report_item",
    schema: expectedReportItemSchema,
    valid: {
      menu_item_id: "item_001",
      item_name: "招牌餐盒",
      unit_price: 80,
      quantity: 3,
      total_amount: 240,
    },
    ids: [["menu_item_id"]],
    names: [["item_name"]],
    positiveInts: [["unit_price"], ["quantity"], ["total_amount"]],
  },
  {
    name: "expected_report",
    schema: expectedReportSchema,
    valid: {
      event_id: "event_001",
      order_count: 2,
      portion_count: 3,
      total_amount: 240,
      items: [
        {
          menu_item_id: "item_001",
          item_name: "招牌餐盒",
          unit_price: 80,
          quantity: 3,
          total_amount: 240,
        },
      ],
    },
    nested: [["items", 0]],
    ids: [["event_id"], ["items", 0, "menu_item_id"]],
    names: [["items", 0, "item_name"]],
    positiveInts: [["items", 0, "unit_price"], ["items", 0, "quantity"], ["items", 0, "total_amount"]],
    countInts: [["order_count"], ["portion_count"], ["total_amount"]],
  },
  {
    name: "expected_wish_ranking",
    schema: expectedWishRankingSchema,
    valid: { category_id: "category_001", vote_count: 2 },
    ids: [["category_id"]],
    countInts: [["vote_count"]],
  },
  {
    name: "expected_review_summary",
    schema: expectedReviewSummarySchema,
    valid: { vendor_id: "vendor_001", review_count: 1, rating_average: 4.5 },
    ids: [["vendor_id"]],
    countInts: [["review_count"]],
  },
];

function withValue(source: unknown, path: Path, value: unknown): Record<string, unknown> {
  const copy = structuredClone(source) as Record<string, unknown>;
  let cursor: Record<string | number, unknown> = copy;
  for (const key of path.slice(0, -1)) {
    cursor = cursor[key] as Record<string | number, unknown>;
  }
  const last = path[path.length - 1];
  if (last === undefined) throw new Error("空路徑");
  cursor[last] = value;
  return copy;
}

function without(source: unknown, key: string): Record<string, unknown> {
  const copy = structuredClone(source) as Record<string, unknown>;
  delete copy[key];
  return copy;
}

const label = (path: Path) => path.join(".");

/** 這個欄位的 null 反例：欄位本來就可為 null 時回傳空陣列 */
function nullBad(entity: EntityCase, path: Path): unknown[] {
  return (entity.nullable ?? []).some((p) => label(p) === label(path)) ? [] : [null];
}

function rejected(schema: ZodType, value: unknown): boolean {
  return !schema.safeParse(value).success;
}

describe.each(entityCases)("$name", (entity) => {
  const { schema, valid } = entity;

  it("合法樣本通過", () => {
    expect(schema.safeParse(valid).success).toBe(true);
  });

  it("多一個未知鍵被擋（頂層與巢狀）", () => {
    expect(rejected(schema, { ...valid, vendorName: "x" })).toBe(true);
    for (const path of entity.nested ?? []) {
      expect(rejected(schema, withValue(valid, [...path, "vendorName"], "x")), label(path)).toBe(true);
    }
  });

  it("少任何一個欄位都被擋", () => {
    for (const key of Object.keys(valid)) {
      expect(rejected(schema, without(valid, key)), key).toBe(true);
    }
  });

  it("識別碼與外鍵欄位：空字串、數字、null 被擋", () => {
    for (const path of entity.ids ?? []) {
      for (const bad of ["", 1, null]) {
        expect(rejected(schema, withValue(valid, path, bad)), `${label(path)}=${String(bad)}`).toBe(true);
      }
    }
  });

  it("名稱欄位：空字串、null 被擋", () => {
    for (const path of entity.names ?? []) {
      for (const bad of ["", null]) {
        expect(rejected(schema, withValue(valid, path, bad)), `${label(path)}=${String(bad)}`).toBe(true);
      }
    }
  });

  it("金額與數量欄位：0、-1、小數、字串、null 被擋", () => {
    for (const path of entity.positiveInts ?? []) {
      for (const bad of [0, -1, 1.5, "80", ...nullBad(entity, path)]) {
        expect(rejected(schema, withValue(valid, path, bad)), `${label(path)}=${String(bad)}`).toBe(true);
      }
    }
  });

  it("統計數字欄位：-1、小數、null 被擋，0 通過", () => {
    for (const path of entity.countInts ?? []) {
      for (const bad of [-1, 1.5, ...nullBad(entity, path)]) {
        expect(rejected(schema, withValue(valid, path, bad)), `${label(path)}=${bad}`).toBe(true);
      }
      expect(schema.safeParse(withValue(valid, path, 0)).success, label(path)).toBe(true);
    }
  });

  it("日期欄位：2026/12/05 與帶時間的值被擋", () => {
    for (const path of entity.dates ?? []) {
      for (const bad of ["2026/12/05", "2026-12-05T10:00:00+08:00", "2026-13-05", ...nullBad(entity, path)]) {
        expect(rejected(schema, withValue(valid, path, bad)), `${label(path)}=${String(bad)}`).toBe(true);
      }
    }
  });

  it("時間戳記欄位：不帶時區、只有日期、null 被擋", () => {
    for (const path of entity.timestamps ?? []) {
      for (const bad of ["2026-12-05T10:00:00", "2026-12-05", ...nullBad(entity, path)]) {
        expect(rejected(schema, withValue(valid, path, bad)), `${label(path)}=${String(bad)}`).toBe(true);
      }
    }
  });

  it("列舉欄位：不在清單內的值、null 被擋", () => {
    for (const [path, bad] of entity.enums ?? []) {
      for (const value of [bad, ...nullBad(entity, path)]) {
        expect(rejected(schema, withValue(valid, path, value)), `${label(path)}=${String(value)}`).toBe(true);
      }
    }
  });
});

describe("draft_items.warnings", () => {
  const base = entityCases.find((c) => c.name === "draft_item")?.valid;

  it("必須是字串陣列：[1]、字串、null 被擋", () => {
    for (const bad of [[1], "x", null]) {
      expect(rejected(draftItemSchema, withValue(base, ["warnings"], bad)), JSON.stringify(bad)).toBe(true);
    }
    expect(draftItemSchema.safeParse(withValue(base, ["warnings"], ["缺少價格"])).success).toBe(true);
  });
});

describe("示範資料整檔", () => {
  const base = Object.fromEntries(Object.keys(contract.demoDataSchema.shape).map((key) => [key, key === "meta" ? {
    description: "共用規格與驗收資料",
    timezone: "Asia/Taipei",
    currency: "TWD",
    reference_time: "2026-12-05T11:20:00+08:00",
  } : []]));

  it("合法樣本通過；多一個未知頂層鍵被擋", () => {
    expect(contract.demoDataSchema.safeParse(base).success).toBe(true);
    expect(rejected(contract.demoDataSchema, { ...base, vendorName: [] })).toBe(true);
  });

  it("少任一個頂層鍵都被擋", () => {
    for (const key of Object.keys(base)) {
      expect(rejected(contract.demoDataSchema, without(base, key)), key).toBe(true);
    }
  });
});

describe("可為 null 的欄位", () => {
  it("draft_items.unit_price 可為 null", () => {
    expect(
      menuImportSchema.safeParse(
        withValue(entityCases.find((c) => c.name === "menu_import")?.valid, ["draft_items", 0, "unit_price"], null),
      ).success,
    ).toBe(true);
    expect(draftItemSchema.safeParse({ name: "招牌餐盒", unit_price: null, warnings: ["缺少價格"] }).success).toBe(true);
  });

  it("orders.collected_at 可為 null，也可為帶時區的時間戳記", () => {
    const base = entityCases.find((c) => c.name === "order")?.valid;
    expect(orderSchema.safeParse(withValue(base, ["collected_at"], null)).success).toBe(true);
    expect(orderSchema.safeParse(withValue(base, ["collected_at"], "2026-12-05T11:05:00+08:00")).success).toBe(true);
  });

  it("applications.reject_reason 可為 null，但空字串被擋", () => {
    const base = entityCases.find((c) => c.name === "application")?.valid;
    expect(applicationSchema.safeParse(withValue(base, ["reject_reason"], null)).success).toBe(true);
    expect(applicationSchema.safeParse(withValue(base, ["reject_reason"], "測試退回情境")).success).toBe(true);
    expect(applicationSchema.safeParse(withValue(base, ["reject_reason"], "")).success).toBe(false);
  });

  it("rating_average 可為 null，但不能超出 1–5", () => {
    const base = entityCases.find((c) => c.name === "expected_review_summary")?.valid;
    expect(expectedReviewSummarySchema.safeParse(withValue(base, ["rating_average"], null)).success).toBe(true);
    for (const bad of [0.9, 5.1, "4"]) {
      expect(rejected(expectedReviewSummarySchema, withValue(base, ["rating_average"], bad)), String(bad)).toBe(true);
    }
  });
});

describe("評論", () => {
  const base = entityCases.find((c) => c.name === "review")?.valid;

  it("rating 0、6、4.5、字串被擋；1 與 5 通過", () => {
    for (const rating of [0, 6, 4.5, "5", null]) {
      expect(rejected(reviewSchema, withValue(base, ["rating"], rating)), String(rating)).toBe(true);
    }
    for (const rating of [1, 5]) {
      expect(reviewSchema.safeParse(withValue(base, ["rating"], rating)).success).toBe(true);
    }
  });

  it("301 字 comment 被擋，300 字與空字串通過", () => {
    expect(rejected(reviewSchema, withValue(base, ["comment"], "啊".repeat(301)))).toBe(true);
    expect(reviewSchema.safeParse(withValue(base, ["comment"], "啊".repeat(300))).success).toBe(true);
    expect(reviewSchema.safeParse(withValue(base, ["comment"], "")).success).toBe(true);
    expect(rejected(reviewSchema, withValue(base, ["comment"], null))).toBe(true);
  });
});

describe("時段定義", () => {
  const base = entityCases.find((c) => c.name === "slot")?.valid;

  it("start_time、end_time 必須是 HH:MM", () => {
    for (const key of ["start_time", "end_time"]) {
      for (const bad of ["11", "24:00", "11:60", "11:00:00", "", 1100]) {
        expect(rejected(slotDefinitionSchema, withValue(base, [key], bad)), `${key}=${String(bad)}`).toBe(true);
      }
    }
  });
});

describe("示範資料 meta", () => {
  const base = {
    description: "共用規格與驗收資料",
    timezone: "Asia/Taipei",
    currency: "TWD",
    reference_time: "2026-12-05T11:20:00+08:00",
  };

  it("合法樣本通過；多鍵、錯時區、錯幣別、不帶時區的時間被擋", () => {
    expect(contract.demoMetaSchema.safeParse(base).success).toBe(true);
    expect(rejected(contract.demoMetaSchema, { ...base, vendorName: "x" })).toBe(true);
    expect(rejected(contract.demoMetaSchema, { ...base, timezone: "UTC" })).toBe(true);
    expect(rejected(contract.demoMetaSchema, { ...base, currency: "USD" })).toBe(true);
    expect(rejected(contract.demoMetaSchema, { ...base, reference_time: "2026-12-05T11:20:00" })).toBe(true);
  });
});

describe("列舉", () => {
  it("每個列舉的成員與規格原文逐一相等", () => {
    expect([...applicationStatusSchema.options]).toEqual(["pending", "approved", "rejected"]);
    expect([...orderStatusSchema.options]).toEqual(["reserved", "collected"]);
    expect([...menuImportStatusSchema.options]).toEqual(["draft", "published"]);
    expect([...slotSchema.options]).toEqual(["lunch", "dinner"]);
    expect([...userRoleSchema.options]).toEqual(["admin", "vendor", "student"]);
  });

  it("cancelled 與 breakfast 被擋", () => {
    expect(applicationStatusSchema.safeParse("cancelled").success).toBe(false);
    expect(orderStatusSchema.safeParse("cancelled").success).toBe(false);
    expect(slotSchema.safeParse("breakfast").success).toBe(false);
  });
});

describe("守衛：每個匯出的物件 schema 都有反例", () => {
  /** 不在案例表、但有專屬反例測試的 schema */
  const testedElsewhere = new Map<unknown, string>([
    [contract.demoMetaSchema, "「示範資料 meta」describe 有專屬反例"],
    [contract.demoDataSchema, "「示範資料整檔」describe 有專屬反例"],
  ]);

  it("契約匯出的每個 Zod 物件 schema 都在案例表或明列的豁免清單", () => {
    const covered = new Set<unknown>(entityCases.map((c) => c.schema));
    const objectSchemas = Object.entries(contract).filter(([, value]) => value instanceof z.ZodObject);
    expect(objectSchemas.length).toBeGreaterThanOrEqual(20);
    const missing = objectSchemas
      .filter(([, value]) => !covered.has(value) && !testedElsewhere.has(value))
      .map(([name]) => name);
    expect(missing).toEqual([]);
  });
});

describe("鍵名", () => {
  it("所有 schema 的鍵都是 snake_case", () => {
    const snakeCase = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;
    const keys: string[] = [];
    for (const value of Object.values(contract)) {
      const shape = (value as { shape?: Record<string, unknown> }).shape;
      if (shape) keys.push(...Object.keys(shape));
    }
    expect(keys.length).toBeGreaterThan(30);
    expect(keys.filter((key) => !snakeCase.test(key))).toEqual([]);
  });
});
