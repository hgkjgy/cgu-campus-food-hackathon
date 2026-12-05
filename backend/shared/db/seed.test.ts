import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { demoDataSchema, type DemoData } from "../../../contract";
import { clearAllData, createTestDb, seedDemoData, type Db } from "./index";
import { authTableNames, tableNames } from "./schema";

const raw: unknown = JSON.parse(
  readFileSync(new URL("../../../data/demo-data.json", import.meta.url), "utf-8"),
);
const data: DemoData = demoDataSchema.parse(raw);

// Windows 的 CI 上開 PGlite 要好幾秒，hook 的時間上限放寬。
vi.setConfig({ hookTimeout: 30_000 });

let db: Db;

beforeAll(async () => {
  db = await createTestDb({ seed: true });
});

afterAll(async () => {
  await db.close();
});

function byId<T extends { id: string }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

describe("範例資料匯入", () => {
  it.each(tableNames)("%s 讀回來和 data/demo-data.json 逐欄相同", async (table) => {
    const { rows } = await db.query<{ id: string }>(`SELECT * FROM ${table} ORDER BY id`);
    expect(byId<{ id: string }>(rows)).toEqual(byId<{ id: string }>(data[table]));
  });

  it.each(tableNames)("%s 讀回來的每一列符合契約", async (table) => {
    const { rows } = await db.query(`SELECT * FROM ${table} ORDER BY id`);
    expect(demoDataSchema.shape[table].safeParse(rows).success).toBe(true);
  });

  it("每張表筆數等於範例資料", async () => {
    for (const table of tableNames) {
      const { rows } = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`);
      expect(rows[0]?.n, table).toBe(data[table].length);
    }
  });

  it("date 讀成 YYYY-MM-DD、timestamptz 讀成 +08:00 的 ISO 8601", async () => {
    const { rows } = await db.query<{ service_date: unknown; collected_at: unknown }>(
      `SELECT a.service_date, o.collected_at
       FROM applications a, orders o WHERE a.id = 'application_001' AND o.id = 'order_001'`,
    );
    expect(rows[0]).toEqual({ service_date: "2026-12-05", collected_at: "2026-12-05T11:05:00+08:00" });
  });
});

describe("統計由實際紀錄算出", () => {
  it("每個場次的筆數、份數、金額與品項等於 expected_reports", async () => {
    const { rows: totals } = await db.query<{
      event_id: string;
      order_count: number;
      portion_count: number;
      total_amount: number;
    }>(
      `SELECT e.id AS event_id,
              count(DISTINCT o.id)::int AS order_count,
              coalesce(sum(i.quantity), 0)::int AS portion_count,
              coalesce(sum(i.unit_price * i.quantity), 0)::int AS total_amount
       FROM events e
       LEFT JOIN orders o ON o.event_id = e.id
       LEFT JOIN order_items i ON i.order_id = o.id
       GROUP BY e.id ORDER BY e.id`,
    );
    const { rows: items } = await db.query<{
      event_id: string;
      menu_item_id: string;
      item_name: string;
      unit_price: number;
      quantity: number;
      total_amount: number;
    }>(
      `SELECT o.event_id, i.menu_item_id, i.item_name, i.unit_price,
              sum(i.quantity)::int AS quantity,
              sum(i.unit_price * i.quantity)::int AS total_amount
       FROM orders o JOIN order_items i ON i.order_id = o.id
       GROUP BY o.event_id, i.menu_item_id, i.item_name, i.unit_price
       ORDER BY o.event_id, i.menu_item_id`,
    );

    const reports = totals.map((total) => ({
      ...total,
      items: items
        .filter((item) => item.event_id === total.event_id)
        .map((item) => ({
          menu_item_id: item.menu_item_id,
          item_name: item.item_name,
          unit_price: item.unit_price,
          quantity: item.quantity,
          total_amount: item.total_amount,
        })),
    }));
    expect(reports).toEqual(data.expected_reports);
  });

  it("許願票數與排序等於 expected_wish_ranking", async () => {
    const { rows } = await db.query(
      `SELECT c.id AS category_id, count(w.id)::int AS vote_count
       FROM wish_categories c LEFT JOIN wishes w ON w.category_id = c.id
       GROUP BY c.id ORDER BY vote_count DESC, c.id`,
    );
    expect(rows).toEqual(data.expected_wish_ranking);
  });

  it("評論數與平均等於 expected_review_summaries", async () => {
    const { rows } = await db.query(
      `SELECT v.id AS vendor_id,
              count(r.id)::int AS review_count,
              avg(r.rating)::float8 AS rating_average
       FROM vendors v
       LEFT JOIN events e ON e.vendor_id = v.id
       LEFT JOIN orders o ON o.event_id = e.id
       LEFT JOIN reviews r ON r.order_id = o.id
       GROUP BY v.id ORDER BY v.id`,
    );
    expect(rows).toEqual(data.expected_review_summaries);
  });
});

describe("匯入失敗整筆還原", () => {
  it("最後一張表有非法值時，前面的表也不留下", async () => {
    const broken: DemoData = structuredClone(data);
    const [review] = broken.reviews;
    if (!review) throw new Error("範例資料沒有評論");
    review.rating = 6;
    const fresh = await createTestDb();
    try {
      await expect(seedDemoData(fresh, broken)).rejects.toThrow();
      for (const table of ["users", "orders"]) {
        const { rows } = await fresh.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`);
        expect(rows[0]?.n, table).toBe(0);
      }
    } finally {
      await fresh.close();
    }
  });
});

describe("清空與重新匯入", () => {
  it("clearAllData 清空十三張表，之後可以再匯入", async () => {
    await clearAllData(db);
    for (const table of tableNames) {
      const { rows } = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`);
      expect(rows[0]?.n, table).toBe(0);
    }

    await seedDemoData(db, data);
    const { rows } = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM users");
    expect(rows[0]?.n).toBe(data.users.length);
  });

  it("有 session 與密碼資料時 clearAllData 仍成功，兩張身分表也清空", async () => {
    await db.query("INSERT INTO user_credentials (user_id, password_hash) VALUES ('admin_001', 'hash')");
    await db.query(
      "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ('token', 'admin_001', now() + interval '1 day')",
    );
    await clearAllData(db);
    for (const table of [...authTableNames, "users"]) {
      const { rows } = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`);
      expect(rows[0]?.n, table).toBe(0);
    }
    await seedDemoData(db, data);
  });
});
