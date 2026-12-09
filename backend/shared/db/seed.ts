import type { DemoData } from "../../../contract";
import type { Db } from "./client";
import { authTableNames, dishProposalTableNames, tableNames } from "./schema";

type Executor = Pick<Db, "query">;

async function insertRows<T extends Record<string, unknown>>(
  executor: Executor,
  table: (typeof tableNames)[number],
  columns: readonly (keyof T & string)[],
  rows: readonly T[],
  jsonColumns: readonly string[] = [],
): Promise<void> {
  const placeholders = columns.map((column, index) =>
    jsonColumns.includes(column) ? `$${index + 1}::text::jsonb` : `$${index + 1}`,
  );
  const sql = `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${placeholders.join(", ")})`;
  for (const row of rows) {
    const values = columns.map((column) =>
      jsonColumns.includes(column) ? JSON.stringify(row[column]) : row[column],
    );
    await executor.query(sql, values);
  }
}

// expected_* 與 meta 是驗收用的期望值，不寫入資料庫
export async function seedDemoData(db: Db, data: DemoData): Promise<void> {
  await db.transaction(async (tx) => {
    await insertRows(tx, "users", ["id", "role", "name"], data.users);
    await insertRows(tx, "locations", ["id", "name"], data.locations);
    await insertRows(tx, "slots", ["id", "start_time", "end_time"], data.slots);
    await insertRows(tx, "vendors", ["id", "user_id", "name"], data.vendors);
    await insertRows(
      tx,
      "applications",
      ["id", "vendor_id", "location_id", "service_date", "slot", "status", "reject_reason"],
      data.applications,
    );
    await insertRows(
      tx,
      "events",
      ["id", "application_id", "vendor_id", "location_id", "service_date", "slot"],
      data.events,
    );
    await insertRows(tx, "menu_items", ["id", "vendor_id", "name", "unit_price", "description", "photo_url"], data.menu_items);
    await insertRows(
      tx,
      "menu_imports",
      ["id", "vendor_id", "status", "draft_items", "published_item_ids", "created_at"],
      data.menu_imports,
      ["draft_items", "published_item_ids"],
    );
    await insertRows(tx, "wish_categories", ["id", "name"], data.wish_categories);
    await insertRows(tx, "wishes", ["id", "category_id", "student_id", "created_at"], data.wishes);
    await insertRows(
      tx,
      "orders",
      ["id", "event_id", "student_id", "status", "collected_at", "total_amount", "created_at"],
      data.orders,
    );
    await insertRows(
      tx,
      "order_items",
      ["id", "order_id", "menu_item_id", "item_name", "unit_price", "quantity"],
      data.order_items,
    );
    await insertRows(
      tx,
      "reviews",
      ["id", "order_id", "rating", "comment", "created_at"],
      data.reviews,
    );
  });
}

export async function clearAllData(db: Db): Promise<void> {
  await db.exec(`TRUNCATE TABLE ${[...tableNames, ...authTableNames, ...dishProposalTableNames].join(", ")}`);
}
