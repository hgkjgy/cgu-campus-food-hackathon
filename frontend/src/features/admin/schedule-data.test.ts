import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveVendorName } from "./campus-directory";

beforeEach(() => vi.resetModules());

describe("校方展示審核與排程", () => {
  it("上午與午餐在管院重疊一小時，核准不能更動狀態或場次", async () => {
    const api = await import("./schedule-data");
    const directory = await api.readDirectory(true);
    const pending = (await api.readApplications(true)).find(row => row.id === "application_005")!;
    const before = await api.readEvents(pending.service_date, true);
    const conflict = before.find(row => api.overlapWindow(row, pending, true));
    expect(resolveVendorName(directory, pending)).toBe("羅勒義麵號");
    expect(conflict && api.overlapWindow(conflict, pending, true)).toBe("11:00–12:00");
    await expect(api.reviewApplication(pending, { status: "approved" }, true)).rejects.toThrow("衝突");
    expect((await api.readApplications(true)).find(row => row.id === pending.id)?.status).toBe("pending");
    expect(await api.readEvents(pending.service_date, true)).toEqual(before);
  });
  it("核准僅建立一場，月曆和日程都能查到", async () => {
    const api = await import("./schedule-data");
    const pending = (await api.readApplications(true)).find(row => row.id === "application_006")!;
    await api.reviewApplication(pending, { status: "approved" }, true);
    await expect(api.reviewApplication(pending, { status: "approved" }, true)).rejects.toThrow();
    const events = await api.readEvents(pending.service_date, true);
    expect(events).toHaveLength(1);
    expect(await api.readMonthEvents("2026-12", true)).toEqual(expect.arrayContaining(events));
  });
  it("退回理由必填，退回不會出現在場次", async () => {
    const api = await import("./schedule-data");
    const pending = (await api.readApplications(true)).find(row => row.id === "application_004")!;
    await expect(api.reviewApplication(pending, { status: "rejected", reject_reason: " " }, true)).rejects.toThrow("理由");
    await api.reviewApplication(pending, { status: "rejected", reject_reason: "場地維護" }, true);
    expect((await api.readApplications(true)).find(row => row.id === pending.id)).toMatchObject({ status: "rejected", reject_reason: "場地維護" });
    expect((await api.readEvents(pending.service_date, true)).filter(row => row.vendor_id === pending.vendor_id)).toEqual([]);
  });
  it("正式場次沿用 API 時段並與四色校方展示分開", async () => {
    const api = await import("./schedule-data");
    expect(api.demoVenues.map(v => v.name)).toEqual(["明德樓", "工院", "管院", "韻德樓"]);
    expect(new Set(api.demoVenues.map(v => v.tone)).size).toBe(4);
    expect(api.periodLabel("lunch", false)).toContain("14:00");
    expect(api.periodLabel("lunch", true)).toContain("13:00");
  });
});
