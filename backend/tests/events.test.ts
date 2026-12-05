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
    const events = await listEvents("2026-12-05");
    expect(events.sort((left, right) => left.id.localeCompare(right.id))).toMatchObject([
      { id: "event_001", location_id: "location_001", service_date: "2026-12-05", slot: "lunch" },
      { id: "event_002", location_id: "location_002", service_date: "2026-12-05", slot: "dinner" },
    ]);
    expect(await listEvents("2099-12-05")).toEqual([]);
  } finally {
    await db.close();
  }
}, 30000);
