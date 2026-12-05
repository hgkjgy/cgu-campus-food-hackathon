import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../app/api/invitations/[id]/respond/route";
import { getDb, type Db } from "../shared/db/client";
import { createTestDb } from "../shared/db/testing";

vi.mock("../shared/db/client", async importOriginal => ({
  ...await importOriginal<typeof import("../shared/db/client")>(), getDb: vi.fn(),
}));

const vendorOne = "vendor_session=vendor_session_001";
const vendorTwo = "vendor_session=vendor_session_002";
function respond(id: string, body: unknown, cookie = vendorOne) {
  return POST(new NextRequest(`http://localhost/api/invitations/${id}/respond`, {
    method: "POST",
    headers: { cookie, origin: "http://localhost", "content-type": "application/json" },
    body: JSON.stringify(body),
  }), { params: Promise.resolve({ id }) });
}

describe("POST /api/invitations/{id}/respond", () => {
  let db: Db;
  beforeAll(async () => {
    db = await createTestDb({ seed: true });
    vi.mocked(getDb).mockResolvedValue(db);
  });
  beforeEach(() => { vi.stubEnv("NODE_ENV", "development"); });
  afterEach(() => vi.unstubAllEnvs());
  afterAll(async () => { await db?.close(); });

  it("接受邀請時在同一交易建立已核准申請與場次，重複回覆回 409", async () => {
    const response = await respond("invite_001", { status: "accepted" });
    expect(response.status).toBe(201);
    const { rows } = await db.query<{ status: string }>(
      `SELECT a.status FROM events e JOIN applications a ON a.id = e.application_id
        WHERE e.vendor_id = 'vendor_001' AND e.location_id = 'location_001' AND e.service_date = '2026-12-09' AND e.slot = 'lunch'`);
    expect(rows).toEqual([{ status: "approved" }]);
    const again = await respond("invite_001", { status: "declined" });
    expect(again.status).toBe(409);
    await expect(again.json()).resolves.toMatchObject({ error: { code: "ALREADY_RESPONDED" } });
  });

  it("婉拒只記錄回覆，不建立場次", async () => {
    const before = await db.query<{ count: number }>("SELECT count(*)::int AS count FROM events");
    const response = await respond("invite_002", { status: "declined", reason: "設備維修" });
    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({ data: { status: "declined", reason: "設備維修" } });
    const after = await db.query<{ count: number }>("SELECT count(*)::int AS count FROM events");
    expect(after.rows[0]?.count).toBe(before.rows[0]?.count);
  });

  it("不能回覆其他餐車的邀請", async () => {
    const response = await respond("invite_001", { status: "accepted" }, vendorTwo);
    expect(response.status).toBe(403);
  });

  it("場地時段已有場次時回 409 且整批回滾", async () => {
    await db.query(
      `INSERT INTO applications (id, vendor_id, location_id, service_date, slot, status, reject_reason)
       VALUES ('application_conflict', 'vendor_001', 'location_004', '2026-12-18', 'lunch', 'approved', NULL)`);
    await db.query(
      `INSERT INTO events (id, application_id, vendor_id, location_id, service_date, slot)
       VALUES ('event_conflict', 'application_conflict', 'vendor_001', 'location_004', '2026-12-18', 'lunch')`);
    const response = await respond("invite_004", { status: "accepted" }, vendorTwo);
    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "SCHEDULE_CONFLICT" } });
    const saved = await db.query("SELECT 1 FROM invitation_responses WHERE invitation_id = 'invite_004'");
    expect(saved.rows).toHaveLength(0);
  });
});
