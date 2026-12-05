import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { getVendorDemoData } from "../features/vendors/demo-workspace";

function loadWorkspace(session?: string) {
  const request = new NextRequest("http://localhost/vendor/applications", {
    headers: session ? { cookie: `vendor_session=${session}` } : {},
  });
  return getVendorDemoData(request);
}

describe("廠商展示資料", () => {
  it("只提供登入廠商自己的場次、申請、邀請與訂單", async () => {
    const a = await loadWorkspace("vendor_session_001");
    const b = await loadWorkspace("vendor_session_002");
    expect(a?.events.map((event) => event.id)).toEqual(["event_001", "event_002", "event_003"]);
    expect(b?.events.map((event) => event.id)).toEqual(["event_004", "event_005"]);
    expect(a?.applications.map((application) => application.id)).not.toContain("application_002");
    expect(b?.applications.map((application) => application.id)).not.toContain("application_009");
    expect(a?.invitations.map((invitation) => invitation.id)).toEqual(["invite_001", "invite_002"]);
    expect(b?.invitations.map((invitation) => invitation.id)).toEqual(["invite_003", "invite_004"]);
    expect(a?.orders.map((order) => order.id)).toEqual(["order_004", "order_003", "order_002", "order_001"]);
    expect(b?.orders.map((order) => order.id)).toEqual(["order_005"]);
  });

  it("用已核准場次扣除空位，保留待審時段的其他空位", async () => {
    const workspace = await loadWorkspace("vendor_session_001");
    const slots = workspace?.calendar.find((day) => day.service_date === "2026-12-12")?.available_slots;
    expect(slots).not.toContainEqual(expect.objectContaining({ location_id: "location_004", slot: "dinner" }));
    expect(slots).toContainEqual(expect.objectContaining({ location_id: "location_004", slot: "lunch" }));
    expect(slots?.every((slot) => !("vendor_id" in slot))).toBe(true);

    const pending = workspace?.calendar.find((day) => day.service_date === "2026-12-07")?.available_slots;
    expect(pending).toContainEqual(expect.objectContaining({ location_id: "location_002", slot: "dinner" }));
    expect(workspace?.calendar.find((day) => day.service_date === "2026-12-04")?.available_slots).toEqual([]);
  });

  it("匿名訪客和學生讀不到廠商資料", async () => {
    await expect(loadWorkspace()).resolves.toBeNull();
    await expect(loadWorkspace("student_session_001")).resolves.toBeNull();
  });
});
