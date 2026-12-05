import { randomUUID } from "node:crypto";
import { z } from "zod";
import { applicationSchema, applicationStatusSchema, eventSchema, locationSchema, slotDefinitionSchema, slotSchema } from "../../../contract";
import type { AuthUser } from "../../shared/school-access";
import { getDb, isUniqueViolation } from "../../shared/db";
import { HttpError } from "../../shared/http";

const reviewSchema = z.strictObject({
  status: applicationStatusSchema.extract(["approved", "rejected"]), reject_reason: z.string().trim().optional(),
});
const createSchema = z.strictObject({ location_id: z.string().min(1), service_date: z.iso.date(), slot: slotSchema });
const taipeiToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date());
const columns = "id, vendor_id, location_id, service_date, slot, status, reject_reason";

export async function listApplications(user: AuthUser, status?: string) {
  if (user.role === "student") throw new HttpError(403, "FORBIDDEN", "學生無法查看申請。");
  if (status !== undefined && !applicationStatusSchema.safeParse(status).success) {
    throw new HttpError(400, "VALIDATION_ERROR", "非法申請狀態。");
  }
  if (user.role === "vendor" && !user.vendor_id) return [];
  const db = await getDb();
  const { rows } = await db.query(
    `SELECT ${columns} FROM applications
      WHERE ($1::text IS NULL OR vendor_id = $1) AND ($2::text IS NULL OR status = $2)
      ORDER BY service_date, id`, [user.role === "vendor" ? user.vendor_id : null, status ?? null],
  );
  return applicationSchema.array().parse(rows);
}

export async function reviewApplication(id: string, input: Record<string, unknown>) {
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", "審核內容格式錯誤。");
  const { status, reject_reason } = parsed.data;
  if (status === "rejected" && !reject_reason) throw new HttpError(400, "MISSING_REASON", "退回理由不可空白。");
  if (status === "approved" && reject_reason !== undefined) throw new HttpError(400, "VALIDATION_ERROR", "核准時不可提供退回理由。");
  const db = await getDb();
  try {
    return await db.transaction(async tx => {
      const found = await tx.query(`SELECT ${columns} FROM applications WHERE id=$1 FOR UPDATE`, [id]);
      if (!found.rows.length) throw new HttpError(404, "NOT_FOUND", "找不到這筆申請。");
      const current = applicationSchema.parse(found.rows[0]);
      if (current.status !== "pending") throw new HttpError(409, "INVALID_STATUS", "申請已審核。");
      const changed = await tx.query(`UPDATE applications SET status=$1, reject_reason=$2 WHERE id=$3 RETURNING ${columns}`,
        [status, reject_reason ?? null, id]);
      const application = applicationSchema.parse(changed.rows[0]);
      if (status === "rejected") return { application, event: null };
      const result = await tx.query(
        "INSERT INTO events (id,application_id,vendor_id,location_id,service_date,slot) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *",
        ["event_" + randomUUID(), id, current.vendor_id, current.location_id, current.service_date, current.slot],
      );
      return { application, event: eventSchema.parse(result.rows[0]) };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new HttpError(409, "SCHEDULE_CONFLICT", "場地與時段已有其他餐車。");
    throw error;
  }
}

// vendor_id 只取自登入身分；請求帶入 vendor_id 等多餘欄位會被 strictObject 拒絕。
export async function createApplication(user: AuthUser, input: Record<string, unknown>) {
  if (user.role !== "vendor" || !user.vendor_id) throw new HttpError(403, "FORBIDDEN", "只有餐車廠商可以送出進駐申請。");
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", "請提供場地、有效日期，以及午餐或晚餐時段。");
  const { location_id, service_date, slot } = parsed.data;
  if (service_date < taipeiToday()) throw new HttpError(400, "VALIDATION_ERROR", "申請日期不得早於今天。");
  const vendorId = user.vendor_id;
  const db = await getDb();
  return db.transaction(async tx => {
    const location = await tx.query("SELECT id FROM locations WHERE id=$1 FOR SHARE", [location_id]);
    if (!location.rows.length) throw new HttpError(400, "VALIDATION_ERROR", "找不到這個場地。");
    // 鎖住廠商列，讓同一廠商同時送出的相同申請依序檢查。
    await tx.query("SELECT id FROM vendors WHERE id=$1 FOR UPDATE", [vendorId]);
    const duplicate = await tx.query(
      "SELECT id FROM applications WHERE vendor_id=$1 AND location_id=$2 AND service_date=$3 AND slot=$4 AND status='pending'",
      [vendorId, location_id, service_date, slot],
    );
    if (duplicate.rows.length) throw new HttpError(409, "DUPLICATE_APPLICATION", "這個場地與時段已有待審核的申請。");
    const created = await tx.query(
      `INSERT INTO applications (id,vendor_id,location_id,service_date,slot,status,reject_reason)
       VALUES ($1,$2,$3,$4,$5,'pending',NULL) RETURNING ${columns}`,
      ["application_" + randomUUID(), vendorId, location_id, service_date, slot],
    );
    return applicationSchema.parse(created.rows[0]);
  });
}

// 申請表單的場地與時段選項，與排程使用同一份資料庫來源。
export async function getApplicationOptions() {
  const db = await getDb();
  const locations = await db.query("SELECT id, name FROM locations ORDER BY id");
  const slots = await db.query("SELECT id, start_time, end_time FROM slots ORDER BY start_time");
  return { locations: locationSchema.array().parse(locations.rows), slots: slotDefinitionSchema.array().parse(slots.rows) };
}
