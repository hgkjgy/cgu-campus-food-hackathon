import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchStudentEvents, fetchStudentWishCategories, updateStudentWish } from "./student-campus-api";

const event = {
  id: "event_001", application_id: "application_001", vendor_id: "vendor_001", vendor_name: "測試餐車甲",
  location_id: "location_001", service_date: "2026-12-05", slot: "lunch",
};
const category = { id: "category_001", name: "飯盒", vote_count: 2, has_wished: true };
const signal = new AbortController().signal;

afterEach(() => vi.unstubAllGlobals());

function respond(data: unknown, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue(Response.json(data, { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("學生端 B API 串接", () => {
  it("以選取的日期查詢場次，保留同一廠商的不同場次，排除其他日期", async () => {
    const dinner = { ...event, id: "event_002", slot: "dinner" };
    const fetchMock = respond({ data: [event, dinner, { ...event, id: "event_003", service_date: "2026-12-06" }] });

    await expect(fetchStudentEvents("2026-12-05", signal)).resolves.toEqual([event, dinner]);
    expect(fetchMock).toHaveBeenCalledWith("/api/events?service_date=2026-12-05", expect.objectContaining({
      signal, credentials: "same-origin", cache: "no-store",
    }));
  });

  it("場次回傳空清單時維持空清單，未約定的早餐時段視為格式錯誤", async () => {
    respond({ data: [] });
    await expect(fetchStudentEvents("2026-12-05", signal)).resolves.toEqual([]);
    respond({ data: [{ ...event, slot: "breakfast" }] });
    await expect(fetchStudentEvents("2026-12-05", signal)).rejects.toThrow("格式不符合約定");
  });

  it("保留許願類別的伺服器票數、零票及本人是否許願", async () => {
    const zero = { id: "category_002", name: "麵食", vote_count: 0, has_wished: false };
    const fetchMock = respond({ data: [category, zero] });

    await expect(fetchStudentWishCategories(signal)).resolves.toEqual([category, zero]);
    expect(fetchMock).toHaveBeenCalledWith("/api/wish-categories", expect.objectContaining({ signal }));
  });

  it("送出只帶種類 ID，取消將種類 ID 編碼在路徑，兩者採用伺服器結果", async () => {
    const add = { category_id: category.id, has_wished: true, vote_count: 9 };
    const post = respond({ data: add }, 201);
    await expect(updateStudentWish(category.id, false, signal)).resolves.toEqual(add);
    expect(post).toHaveBeenCalledWith("/api/wishes", expect.objectContaining({
      method: "POST", body: JSON.stringify({ category_id: category.id }),
    }));

    const remove = { category_id: "category/001", has_wished: false, vote_count: 8 };
    const deleted = respond({ data: remove });
    await expect(updateStudentWish(remove.category_id, true, signal)).resolves.toEqual(remove);
    expect(deleted).toHaveBeenCalledWith("/api/wishes/category%2F001", expect.objectContaining({ method: "DELETE" }));
  });

  it("其他種類或操作後相反的投票狀態均視為格式錯誤", async () => {
    respond({ data: { category_id: "category_002", has_wished: true, vote_count: 2 } }, 201);
    await expect(updateStudentWish(category.id, false, signal)).rejects.toThrow("格式不符合約定");
    respond({ data: { category_id: category.id, has_wished: true, vote_count: 2 } });
    await expect(updateStudentWish(category.id, true, signal)).rejects.toThrow("格式不符合約定");
  });

  it("保留重複許願和已取消的衝突代碼，未登入時提供共用登入提示", async () => {
    respond({ error: { code: "WISH_ALREADY_EXISTS", message: "已許願" } }, 409);
    await expect(updateStudentWish(category.id, false, signal)).rejects.toMatchObject({ status: 409, code: "WISH_ALREADY_EXISTS" });
    respond({ error: { code: "WISH_NOT_FOUND", message: "查無許願" } }, 404);
    await expect(updateStudentWish(category.id, true, signal)).rejects.toMatchObject({ status: 404, code: "WISH_NOT_FOUND" });
    respond({}, 401);
    await expect(fetchStudentWishCategories(signal)).rejects.toMatchObject({ status: 401, message: "請先登入共用帳號，再重新載入。" });
  });
});
