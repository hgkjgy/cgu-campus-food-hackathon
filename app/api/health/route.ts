import { getDb } from "../../../backend/shared/db";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    const db = await getDb();
    await db.query("SELECT 1");
    return Response.json({ data: { status: "ok" } });
  } catch (error) {
    console.error("健康檢查失敗", error);
    return Response.json({ error: { code: "INTERNAL_ERROR", message: "資料庫暫時無法使用" } }, { status: 500 });
  }
}
