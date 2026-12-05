import { z } from "zod";
import { eventSchema } from "../../../contract";
import { getDb } from "../../shared/db";
import { HttpError } from "../../shared/http";

export async function listEvents(date: string | null) {
  if (!z.iso.date().safeParse(date).success) throw new HttpError(400, "VALIDATION_ERROR", "請提供有效的 service_date。");
  const db = await getDb();
  const { rows } = await db.query(
    "SELECT id, application_id, vendor_id, location_id, service_date, slot FROM events WHERE service_date = $1 ORDER BY slot, location_id, id",
    [date],
  );
  return eventSchema.array().parse(rows);
}
