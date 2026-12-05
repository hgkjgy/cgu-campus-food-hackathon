import { z } from "zod";
import { eventSchema } from "../../../contract";
import { getDb } from "../../shared/db";
import { HttpError } from "../../shared/http";

export async function listEvents(date: string | null) {
  if (!z.iso.date().safeParse(date).success) throw new HttpError(400, "VALIDATION_ERROR", "請提供有效的 service_date。");
  const db = await getDb();
  const { rows } = await db.query(
    `SELECT e.id, e.application_id, e.vendor_id, v.name AS vendor_name, e.location_id, e.service_date, e.slot
     FROM events e JOIN vendors v ON v.id = e.vendor_id WHERE e.service_date = $1 ORDER BY CASE e.slot WHEN 'lunch' THEN 0 ELSE 1 END, e.location_id, e.id`,
    [date],
  );
  return eventSchema.extend({ vendor_name: z.string() }).array().parse(rows);
}
