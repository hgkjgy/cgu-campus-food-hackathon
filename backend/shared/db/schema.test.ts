import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applicationStatusSchema,
  demoDataSchema,
  orderStatusSchema,
  slotSchema,
  type DemoData,
} from "../../../contract";
import { clearAllData, createTestDb, isUniqueViolation, seedDemoData, type Db } from "./index";

const raw: unknown = JSON.parse(
  readFileSync(new URL("../../../data/demo-data.json", import.meta.url), "utf-8"),
);
const data: DemoData = demoDataSchema.parse(raw);

const uniqueViolation = "23505";
const foreignKeyViolation = "23503";
const checkViolation = "23514";

// Windows 的 CI 上開 PGlite 要好幾秒，hook 的時間上限放寬。
vi.setConfig({ hookTimeout: 30_000 });

let db: Db;

beforeAll(async () => {
  db = await createTestDb();
});

afterAll(async () => {
  await db.close();
});

beforeEach(async () => {
  await clearAllData(db);
  await seedDemoData(db, data);
});

async function failure(statement: Promise<unknown>): Promise<unknown> {
  try {
    await statement;
  } catch (error) {
    return error;
  }
  return undefined;
}

function codeOf(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error) return String(error.code);
  return undefined;
}

async function insert(table: string, row: Record<string, unknown>): Promise<void> {
  const columns = Object.keys(row);
  const placeholders = columns.map((_, index) => `$${index + 1}`);
  await db.query(
    `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${placeholders.join(", ")})`,
    Object.values(row),
  );
}

async function count(table: string, where = "true"): Promise<number> {
  const { rows } = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table} WHERE ${where}`);
  return rows[0]?.n ?? -1;
}

const newApplication = {
  id: "application_new",
  vendor_id: "vendor_002",
  location_id: "location_001",
  service_date: "2026-12-06",
  slot: slotSchema.enum.dinner,
  status: applicationStatusSchema.enum.pending,
  reject_reason: null,
};

const newEvent = {
  id: "event_new",
  application_id: "application_new",
  vendor_id: "vendor_002",
  location_id: "location_001",
  service_date: "2026-12-06",
  slot: slotSchema.enum.dinner,
};

const newOrder = {
  id: "order_new",
  event_id: "event_001",
  student_id: "student_002",
  status: orderStatusSchema.enum.reserved,
  collected_at: null,
  total_amount: 80,
  created_at: "2026-12-05T10:30:00+08:00",
};

// 守衛：從系統目錄列出全部限制，和下面寫明的清單比對。
// 拿掉或新增限制時，必須同時更新這份清單與對應的行為測試
describe("限制清單", () => {
  async function constraintsOf(type: "u" | "f" | "c"): Promise<string[]> {
    const { rows } = await db.query<{ item: string }>(
      `SELECT c.conrelid::regclass::text || ':' ||
         (SELECT string_agg(a.attname, ',' ORDER BY k.ord)
          FROM unnest(c.conkey) WITH ORDINALITY AS k(attnum, ord)
          JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum)
         || CASE WHEN c.contype = 'f' THEN '->' || c.confrelid::regclass::text ELSE '' END AS item
       FROM pg_constraint c
       WHERE c.connamespace = 'public'::regnamespace AND c.contype = $1`,
      [type],
    );
    return rows.map((row) => row.item).sort();
  }

  it("唯一限制", async () => {
    expect(await constraintsOf("u")).toEqual(
      [
        "dish_proposals:name_key",
        "events:application_id",
        "events:location_id,service_date,slot",
        "reviews:order_id",
        "vendors:user_id",
        "wishes:student_id,category_id",
      ].sort(),
    );
  });

  it("外鍵", async () => {
    expect(await constraintsOf("f")).toEqual(
      [
        "applications:vendor_id->vendors",
        "applications:location_id->locations",
        "applications:slot->slots",
        "dish_proposals:category_id->wish_categories",
        "dish_proposal_supports:proposal_id->dish_proposals",
        "dish_proposal_supports:student_id->users",
        "events:application_id->applications",
        "events:vendor_id->vendors",
        "events:location_id->locations",
        "events:slot->slots",
        "menu_imports:vendor_id->vendors",
        "menu_items:vendor_id->vendors",
        "order_items:order_id->orders",
        "order_items:menu_item_id->menu_items",
        "orders:event_id->events",
        "orders:student_id->users",
        "reviews:order_id->orders",
        "sessions:user_id->users",
        "user_credentials:user_id->users",
        "vendors:user_id->users",
        "wishes:category_id->wish_categories",
        "wishes:student_id->users",
      ].sort(),
    );
  });

  it("CHECK（表與受檢查的欄位）", async () => {
    expect(await constraintsOf("c")).toEqual(
      [
        "applications:status",
        "applications:status,reject_reason",
        "dish_proposals:name",
        "dish_proposals:note",
        "dish_proposals:photo_type",
        "dish_proposals:photo_type,photo_data",
        "invitation_responses:reason",
        "invitation_responses:status",
        "locations:name",
        "menu_imports:status",
        "menu_items:name",
        "menu_items:unit_price",
        "order_items:item_name",
        "order_items:quantity",
        "order_items:unit_price",
        "orders:status",
        "orders:status,collected_at",
        "orders:total_amount",
        "reviews:comment",
        "reviews:rating",
        "slots:end_time",
        "slots:id",
        "slots:start_time",
        "user_credentials:password_hash",
        "users:name",
        "users:role",
        "vendors:name",
        "wish_categories:name",
      ].sort(),
    );
  });
});

describe("唯一限制", () => {
  it("同場地同日同時段的第二個場次被擋", async () => {
    await insert("applications", { ...newApplication, service_date: "2026-12-05", slot: slotSchema.enum.lunch });
    const error = await failure(
      insert("events", { ...newEvent, service_date: "2026-12-05", slot: slotSchema.enum.lunch }),
    );
    expect(isUniqueViolation(error)).toBe(true);
    expect(await count("events")).toBe(data.events.length);
  });

  it("同一申請的第二個場次被擋", async () => {
    const error = await failure(
      insert("events", {
        ...newEvent,
        application_id: "application_001",
        vendor_id: "vendor_001",
        service_date: "2026-12-06",
      }),
    );
    expect(isUniqueViolation(error)).toBe(true);
    expect(await count("events")).toBe(data.events.length);
  });

  it("同學生同種類的第二票被擋，不同種類可以", async () => {
    const error = await failure(
      insert("wishes", {
        id: "wish_new",
        category_id: "category_003",
        student_id: "student_001",
        created_at: "2026-12-05T10:00:00+08:00",
      }),
    );
    expect(isUniqueViolation(error)).toBe(true);

    await insert("wishes", {
      id: "wish_other",
      category_id: "category_001",
      student_id: "student_001",
      created_at: "2026-12-05T10:00:00+08:00",
    });
    expect(await count("wishes", "student_id = 'student_001'")).toBe(3);
  });

  it("同一使用者的第二個攤商被擋", async () => {
    const [vendor] = data.vendors;
    const error = await failure(
      insert("vendors", { id: "vendor_new", user_id: vendor?.user_id, name: "分身攤商" }),
    );
    expect(isUniqueViolation(error)).toBe(true);
    expect(await count("vendors")).toBe(data.vendors.length);
  });

  it("同一訂單的第二則評論被擋", async () => {
    const error = await failure(
      insert("reviews", {
        id: "review_new",
        order_id: "order_001",
        rating: 4,
        comment: "再評一次",
        created_at: "2026-12-05T12:00:00+08:00",
      }),
    );
    expect(isUniqueViolation(error)).toBe(true);
    expect(await count("reviews")).toBe(data.reviews.length);
  });
});

describe("交易", () => {
  it("核准途中場次衝突時，申請仍是待審、場次數不變", async () => {
    const error = await failure(
      db.transaction(async (tx) => {
        await tx.query("UPDATE applications SET status = $1 WHERE id = $2", [
          applicationStatusSchema.enum.approved,
          "application_002",
        ]);
        await tx.query(
          `INSERT INTO events (id, application_id, vendor_id, location_id, service_date, slot)
           VALUES ('event_conflict', 'application_002', 'vendor_002', 'location_001', '2026-12-05', $1)`,
          [slotSchema.enum.lunch],
        );
      }),
    );
    expect(isUniqueViolation(error)).toBe(true);

    const { rows } = await db.query<{ status: string }>(
      "SELECT status FROM applications WHERE id = 'application_002'",
    );
    expect(rows[0]?.status).toBe(applicationStatusSchema.enum.pending);
    expect(await count("events")).toBe(data.events.length);
  });

  it("同時核准兩筆同時段申請各兩次：場次只有 1 筆、恰好一個成功", async () => {
    for (const [id, vendor] of [
      ["application_a", "vendor_001"],
      ["application_b", "vendor_002"],
    ] as const) {
      await insert("applications", {
        ...newApplication,
        id,
        vendor_id: vendor,
        slot: slotSchema.enum.lunch,
      });
    }

    const approve = (applicationId: string) =>
      db.transaction(async (tx) => {
        await tx.query("UPDATE applications SET status = $1 WHERE id = $2", [
          applicationStatusSchema.enum.approved,
          applicationId,
        ]);
        await tx.query(
          `INSERT INTO events (id, application_id, vendor_id, location_id, service_date, slot)
           SELECT 'event_' || gen_random_uuid()::text, id, vendor_id, location_id, service_date, slot
           FROM applications WHERE id = $1`,
          [applicationId],
        );
      });

    const results = await Promise.allSettled([
      approve("application_a"),
      approve("application_a"),
      approve("application_b"),
      approve("application_b"),
    ]);

    const rejected = results.filter((result) => result.status === "rejected");
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(rejected).toHaveLength(3);
    for (const result of rejected) expect(isUniqueViolation(result.reason)).toBe(true);

    expect(await count("events", "service_date = '2026-12-06'")).toBe(1);
    expect(
      await count(
        "applications",
        `service_date = '2026-12-06' AND status = '${applicationStatusSchema.enum.approved}'`,
      ),
    ).toBe(1);
  });
});

describe("CHECK 限制", () => {
  const cases: { name: string; table: string; row: Record<string, unknown> }[] = [
    {
      name: "非法的使用者角色",
      table: "users",
      row: { id: "user_new", role: "hacker", name: "壞人" },
    },
    {
      name: "非法的申請狀態",
      table: "applications",
      row: { ...newApplication, status: "archived" },
    },
    {
      name: "退回的申請沒有理由",
      table: "applications",
      row: { ...newApplication, status: applicationStatusSchema.enum.rejected, reject_reason: null },
    },
    {
      name: "非退回的申請帶著理由",
      table: "applications",
      row: { ...newApplication, reject_reason: "不該有" },
    },
    {
      name: "非法的訂單狀態",
      table: "orders",
      row: { ...newOrder, status: "lost" },
    },
    {
      name: "已取餐的訂單沒有取餐時間",
      table: "orders",
      row: { ...newOrder, status: orderStatusSchema.enum.collected, collected_at: null },
    },
    {
      name: "未取餐的訂單帶著取餐時間",
      table: "orders",
      row: { ...newOrder, collected_at: "2026-12-05T11:00:00+08:00" },
    },
    {
      name: "訂單總額為 0",
      table: "orders",
      row: { ...newOrder, total_amount: 0 },
    },
    {
      name: "菜單單價為 0",
      table: "menu_items",
      row: { id: "item_new", vendor_id: "vendor_001", name: "免費餐", unit_price: 0 },
    },
    {
      name: "訂單明細單價為 0",
      table: "order_items",
      row: {
        id: "order_item_new",
        order_id: "order_001",
        menu_item_id: "item_001",
        item_name: "招牌餐盒",
        unit_price: 0,
        quantity: 1,
      },
    },
    {
      name: "訂單明細數量為 0",
      table: "order_items",
      row: {
        id: "order_item_new",
        order_id: "order_001",
        menu_item_id: "item_001",
        item_name: "招牌餐盒",
        unit_price: 80,
        quantity: 0,
      },
    },
    {
      name: "評分 6",
      table: "reviews",
      row: {
        id: "review_new",
        order_id: "order_002",
        rating: 6,
        comment: "太好吃",
        created_at: "2026-12-05T12:00:00+08:00",
      },
    },
    {
      name: "評分 0",
      table: "reviews",
      row: {
        id: "review_new",
        order_id: "order_002",
        rating: 0,
        comment: "太難吃",
        created_at: "2026-12-05T12:00:00+08:00",
      },
    },
    {
      name: "評論 301 字",
      table: "reviews",
      row: {
        id: "review_new",
        order_id: "order_002",
        rating: 5,
        comment: "好".repeat(301),
        created_at: "2026-12-05T12:00:00+08:00",
      },
    },
    {
      name: "空字串名稱",
      table: "locations",
      row: { id: "location_new", name: "" },
    },
    {
      name: "使用者名稱為空字串",
      table: "users",
      row: { id: "user_new", role: "student", name: "" },
    },
    {
      name: "攤商名稱為空字串",
      table: "vendors",
      row: { id: "vendor_new", user_id: "student_001", name: "" },
    },
    {
      name: "菜單品項名稱為空字串",
      table: "menu_items",
      row: { id: "item_new", vendor_id: "vendor_001", name: "", unit_price: 80 },
    },
    {
      name: "許願種類名稱為空字串",
      table: "wish_categories",
      row: { id: "category_new", name: "" },
    },
    {
      name: "訂單明細品名為空字串",
      table: "order_items",
      row: {
        id: "order_item_new",
        order_id: "order_001",
        menu_item_id: "item_001",
        item_name: "",
        unit_price: 80,
        quantity: 1,
      },
    },
    {
      name: "非法的菜單匯入狀態",
      table: "menu_imports",
      row: {
        id: "import_new",
        vendor_id: "vendor_001",
        status: "bogus",
        draft_items: "[]",
        published_item_ids: "[]",
        created_at: "2026-12-05T10:00:00+08:00",
      },
    },
    {
      name: "密碼雜湊為空字串",
      table: "user_credentials",
      row: { user_id: "student_001", password_hash: "" },
    },
    {
      name: "不在契約內的時段代號",
      table: "slots",
      row: { id: "midnight", start_time: "23:00", end_time: "23:30" },
    },
    {
      name: "開始時間不是 HH:MM",
      table: "slots",
      row: { id: slotSchema.enum.lunch, start_time: "24:00", end_time: "13:00" },
    },
    {
      name: "結束時間不是 HH:MM",
      table: "slots",
      row: { id: slotSchema.enum.lunch, start_time: "12:00", end_time: "12:60" },
    },
  ];

  it.each(cases)("$name 被擋", async ({ table, row }) => {
    const error = await failure(insert(table, row));
    expect(codeOf(error)).toBe(checkViolation);
  });

  it("評論 300 字與評分 5 可以寫入", async () => {
    await insert("reviews", {
      id: "review_new",
      order_id: "order_002",
      rating: 5,
      comment: "好".repeat(300),
      created_at: "2026-12-05T12:00:00+08:00",
    });
    expect(await count("reviews")).toBe(data.reviews.length + 1);
  });

  it("評論為空字串可以寫入", async () => {
    await insert("reviews", {
      id: "review_new",
      order_id: "order_002",
      rating: 3,
      comment: "",
      created_at: "2026-12-05T12:00:00+08:00",
    });
    expect(await count("reviews", "comment = ''")).toBe(1);
  });
});

describe("外鍵", () => {
  const cases: { name: string; table: string; row: Record<string, unknown> }[] = [
    {
      name: "不存在的 vendor_id（申請）",
      table: "applications",
      row: { ...newApplication, vendor_id: "vendor_missing" },
    },
    {
      name: "不存在的 vendor_id（場次）",
      table: "events",
      row: { ...newEvent, application_id: "application_002", vendor_id: "vendor_missing" },
    },
    {
      name: "不存在的 event_id（訂單）",
      table: "orders",
      row: { ...newOrder, event_id: "event_missing" },
    },
    {
      name: "不存在的 order_id（訂單明細）",
      table: "order_items",
      row: {
        id: "order_item_new",
        order_id: "order_missing",
        menu_item_id: "item_001",
        item_name: "招牌餐盒",
        unit_price: 80,
        quantity: 1,
      },
    },
    {
      name: "不存在的 menu_item_id（訂單明細）",
      table: "order_items",
      row: {
        id: "order_item_new",
        order_id: "order_001",
        menu_item_id: "item_missing",
        item_name: "招牌餐盒",
        unit_price: 80,
        quantity: 1,
      },
    },
    {
      name: "不存在的 order_id（評論）",
      table: "reviews",
      row: {
        id: "review_new",
        order_id: "order_missing",
        rating: 5,
        comment: "好",
        created_at: "2026-12-05T12:00:00+08:00",
      },
    },
    {
      name: "不存在的時段",
      table: "applications",
      row: { ...newApplication, slot: "midnight" },
    },
    {
      name: "不存在的 category_id（許願）",
      table: "wishes",
      row: {
        id: "wish_new",
        category_id: "category_missing",
        student_id: "student_001",
        created_at: "2026-12-05T10:00:00+08:00",
      },
    },
    {
      name: "不存在的 student_id（許願）",
      table: "wishes",
      row: {
        id: "wish_new",
        category_id: "category_001",
        student_id: "student_missing",
        created_at: "2026-12-05T10:00:00+08:00",
      },
    },
    {
      name: "不存在的 student_id（訂單）",
      table: "orders",
      row: { ...newOrder, student_id: "student_missing" },
    },
    {
      name: "不存在的 application_id（場次）",
      table: "events",
      row: { ...newEvent, application_id: "application_missing", vendor_id: "vendor_002" },
    },
    {
      name: "不存在的 location_id（場次）",
      table: "events",
      row: {
        ...newEvent,
        application_id: "application_002",
        vendor_id: "vendor_002",
        location_id: "location_missing",
      },
    },
    {
      name: "不存在的 user_id（密碼）",
      table: "user_credentials",
      row: { user_id: "user_missing", password_hash: "hash" },
    },
    {
      name: "不存在的 user_id（session）",
      table: "sessions",
      row: { token_hash: "token_new", user_id: "user_missing", expires_at: "2026-12-12T10:00:00+08:00" },
    },
  ];

  it.each(cases)("$name 被擋", async ({ table, row }) => {
    const error = await failure(insert(table, row));
    expect(codeOf(error)).toBe(foreignKeyViolation);
  });

  it("唯一限制的錯誤碼是 23505", async () => {
    const error = await failure(insert("locations", { id: "location_001", name: "重複" }));
    expect(codeOf(error)).toBe(uniqueViolation);
  });
});
