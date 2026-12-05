import { expect, test, vi } from "vitest";
import { createTestDb } from "../shared/db";
import { listEvents } from "../features/events/service";

const injected = vi.hoisted(() => ({ getDb: vi.fn() }));
vi.mock("../shared/db", async importOriginal => ({
  ...await importOriginal<typeof import("../shared/db")>(), getDb: injected.getDb,
}));

test("只傳回指定日期的契約場次", async () => {
  await expect(listEvents("2026-99-99")).rejects.toMatchObject({ status: 400 });
  const db = await createTestDb({ seed: true });
  injected.getDb.mockResolvedValue(db);
  try {
    expect(await listEvents("2026-12-05")).toMatchObject([{ id: "event_001", location_id: "location_001" }]);
    expect(await listEvents("2099-12-05")).toEqual([]);
  } finally {
    await db.close();
  }
}, 30000);
