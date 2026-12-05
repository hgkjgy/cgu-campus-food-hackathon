import { randomUUID } from "node:crypto";
import { z } from "zod";
import { applicationSchema, applicationStatusSchema, eventSchema, slotSchema } from "../../../contract";
import type { AuthUser } from "../../shared/admin-session";
import { getDb, isUniqueViolation } from "../../shared/db";
import { HttpError } from "../../shared/http";

const createSchema = z.strictObject({ location_id: z.string().min(1), service_date: z.iso.date(), slot: slotSchema });
const reviewSchema = z.strictObject({
  status: applicationStatusSchema.extract(["approved", "rejected"]), reject_reason: z.string().trim().optional(),
});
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

export async function createApplication(user: AuthUser, input: Record<string, unknown>) {
  if (user.role !== "vendor" || !user.vendor_id) throw new HttpError(403, "FORBIDDEN", "只有廠商可以提出申請。");
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", "場地、日期或時段格式錯誤。");
  const { service_date, slot, location_id } = parsed.data;
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Taipei" }).format(new Date());
  if (service_date < today) throw new HttpError(400, "VALIDATION_ERROR", "服務日期不可早於臺北今日。");
  const db = await getDb();
  return db.transaction(async tx => {
    const location = await tx.query("SELECT id FROM locations WHERE id = $1", [location_id]);
    if (!location.rows.length) throw new HttpError(400, "LOCATION_NOT_FOUND", "找不到指定場地。");
    const { rows } = await tx.query(
      `INSERT INTO applications (id, vendor_id, location_id, service_date, slot, status)
       VALUES ($1,$2,$3,$4,$5,'pending') RETURNING ${columns}`,
      ["application_" + randomUUID(), user.vendor_id, location_id, service_date, slot],
    );
    return applicationSchema.parse(rows[0]);
  });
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
