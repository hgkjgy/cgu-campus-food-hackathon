import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "../../app/api/campus-directory/route";
import { developmentAuthProvider } from "../shared/auth";
import { getDb } from "../shared/db/index";
import { createTestDb } from "../shared/db/testing";

vi.mock("../shared/db/index", () => ({ getDb: vi.fn() }));
afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks(); });

describe("校方餐車與場地名稱對照", () => {
  it.each([[401, "UNAUTHENTICATED", ""], [403, "FORBIDDEN", "vendor_session=vendor_session_001"]] as const)(
    "授權失敗時回傳 %i，且不查詢目錄",
    async (status, code, cookie) => {
      const response = await GET(new NextRequest("http://localhost/api/campus-directory", { headers: { cookie } }));
      expect(getDb).not.toHaveBeenCalled();
      expect(response.status).toBe(status);
      await expect(response.json()).resolves.toMatchObject({ error: { code } });
    },
  );

  it("讀取資料庫裡最新的名稱，僅回傳 id 與 name", async () => {
    const db = await createTestDb({ seed: true });
    try {
      await db.query("UPDATE vendors SET name = $1 WHERE id = $2", ["更新後的餐車甲", "vendor_001"]);
      vi.spyOn(developmentAuthProvider, "getCurrentUser").mockResolvedValueOnce({ id: "admin_001", role: "admin" });
      vi.mocked(getDb).mockResolvedValueOnce(db);
      const response = await GET(new NextRequest("http://localhost/api/campus-directory"));
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ data: {
        vendors: [
          { id: "vendor_001", name: "更新後的餐車甲" }, { id: "vendor_002", name: "測試餐車乙" },
          { id: "vendor_003", name: "羅勒義麵號" }, { id: "vendor_004", name: "炭火街角" },
          { id: "vendor_005", name: "小田園蔬食車" },
        ],
        locations: [
          { id: "location_001", name: "明德樓" }, { id: "location_002", name: "蘊德樓" },
          { id: "location_003", name: "工院" }, { id: "location_004", name: "管院" },
        ],
      } });
    } finally {
      await db.close();
    }
  }, 60_000);
});
