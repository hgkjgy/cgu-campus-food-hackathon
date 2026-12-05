import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { listEvents } from "../features/events/service";
import { getDb, type Db } from "../shared/db/client";
import { createTestDb } from "../shared/db/testing";

vi.mock("../shared/db/client", async importOriginal => ({
  ...await importOriginal<typeof import("../shared/db/client")>(), getDb: vi.fn(),
}));

describe("場次查詢", () => {
  let db: Db;
  beforeAll(async () => {
    db = await createTestDb({ seed: true });
    vi.mocked(getDb).mockResolvedValue(db);
  });
  afterAll(async () => { await db?.close(); });

  it("依日期只列已建立場次，帶出資料庫的廠商名稱", async () => {
    await expect(listEvents("2026-12-05")).resolves.toEqual([
      { id: "event_002", application_id: "application_004", vendor_id: "vendor_001",
        vendor_name: "測試餐車甲", location_id: "location_002", service_date: "2026-12-05", slot: "dinner" },
      { id: "event_001", application_id: "application_001", vendor_id: "vendor_001",
        vendor_name: "測試餐車甲", location_id: "location_001", service_date: "2026-12-05", slot: "lunch" },
    ]);
    await expect(listEvents("2026-12-06")).resolves.toEqual([]);
    await expect(listEvents("2026-02-30")).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });
  });
});
