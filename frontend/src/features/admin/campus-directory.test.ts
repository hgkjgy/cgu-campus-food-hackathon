import { afterEach, describe, expect, it, vi } from "vitest";
import { loadCampusDirectory, resolveLocationName, resolveVendorName, resolveVenueTone } from "./campus-directory";

const directory = {
  vendors: [{ id: "vendor_002", name: "測試餐車乙" }],
  locations: [{ id: "north-campus", name: "蘊德樓" }],
};

afterEach(() => vi.unstubAllGlobals());

describe("校方審核與月曆的名稱對照", () => {
  it("用目錄的名稱顯示餐車與場地，舊名稱僅用於目錄缺少該筆時", () => {
    expect(resolveVendorName(directory, { vendor_id: "vendor_002", vendor_name: "舊名" })).toBe("測試餐車乙");
    expect(resolveLocationName(directory, { location_id: "north-campus", location_name: "舊地點" })).toBe("蘊德樓");
    expect(resolveVendorName(directory, { vendor_id: "other", vendor_name: "新餐車" })).toBe("新餐車");
    expect(resolveLocationName(directory, { location_id: "other", location_name: "新場地" })).toBe("新場地");
    expect(resolveVendorName(directory, { vendor_id: "vendor_123" })).toBe("vendor_123");
    expect(resolveLocationName(directory, { location_id: "location_123" })).toBe("location_123");
  });

  it.each([
    ["明德樓", "apricot"], ["工院", "jade"], ["管院", "indigo"],
    ["蘊德樓", "plum"], ["韻德樓", "plum"],
  ])("以 %s 的名稱套用固定色", (name, tone) => {
    expect(resolveVenueTone({ vendors: [], locations: [{ id: "new-id", name }] }, { location_id: "new-id" })).toBe(tone);
  });

  it("額外登錄的場地保留固定色，目錄缺少的場地顯示中性色", () => {
    const item = { location_id: "location_001" };
    const registered = { vendors: [], locations: [{ id: item.location_id, name: "活動中心廣場" }] };
    const tone = resolveVenueTone(registered, item);
    expect(["apricot", "jade", "indigo", "plum"]).toContain(tone);
    expect(resolveVenueTone({ vendors: [], locations: [...directory.locations, ...registered.locations] }, item)).toBe(tone);
    expect(resolveVenueTone(directory, { location_id: "unknown" })).toBe("neutral");
  });

  it("將中止訊號傳入 API，並驗證目錄回應", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ data: directory }));
    vi.stubGlobal("fetch", fetcher);
    const signal = new AbortController().signal;
    await expect(loadCampusDirectory(signal)).resolves.toEqual(directory);
    expect(fetcher).toHaveBeenCalledWith("/api/campus-directory", expect.objectContaining({ signal, credentials: "same-origin" }));
  });

  it("未登入或錯誤格式都顯示載入失敗", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response(null, { status: 401 })).mockResolvedValueOnce(Response.json({ data: {} })));
    await expect(loadCampusDirectory()).rejects.toThrow("請先登入");
    await expect(loadCampusDirectory()).rejects.toThrow("資料格式不符");
  });
});
