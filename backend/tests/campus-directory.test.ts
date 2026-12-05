import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../app/api/campus-directory/route";
import { requireUser } from "../shared/admin-session";
import { getDb } from "../shared/db/index";
import { createTestDb } from "../shared/db/testing";
import { HttpError } from "../shared/http";

vi.mock("../shared/admin-session", () => ({ requireUser: vi.fn() }));
vi.mock("../shared/db/index", () => ({ getDb: vi.fn() }));
afterEach(() => vi.clearAllMocks());

describe("校方餐車與場地名稱對照", () => {
  it.each([[401, "UNAUTHENTICATED"], [403, "FORBIDDEN"]] as const)(
    "授權失敗時回傳 %i，且不查詢目錄",
    async (status, code) => {
      vi.mocked(requireUser).mockRejectedValueOnce(new HttpError(status, code, "請使用校方帳號。"));
      const response = await GET();
      expect(requireUser).toHaveBeenCalledWith("admin");
      expect(getDb).not.toHaveBeenCalled();
      expect(response.status).toBe(status);
      await expect(response.json()).resolves.toMatchObject({ error: { code } });
    },
  );

  it("讀取資料庫裡最新的名稱，僅回傳 id 與 name", async () => {
    const db = await createTestDb({ seed: true });
    try {
      await db.query("UPDATE vendors SET name = $1 WHERE id = $2", ["更新後的餐車甲", "vendor_001"]);
      vi.mocked(requireUser).mockResolvedValueOnce({ id: "admin_001", role: "admin", name: "測試校方", vendor_id: null });
      vi.mocked(getDb).mockResolvedValueOnce(db);
      const response = await GET();
      expect(requireUser).toHaveBeenCalledWith("admin");
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ data: {
        vendors: [{ id: "vendor_001", name: "更新後的餐車甲" }, { id: "vendor_002", name: "測試餐車乙" }],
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
