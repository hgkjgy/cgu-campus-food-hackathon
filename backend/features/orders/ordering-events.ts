import { z } from "zod";
import type { StudentOrderPickup } from "../../../contract";
import type { Db } from "../../shared/db";

export type OrderingEvent = StudentOrderPickup & { vendor_id: string; vendor_name: string; closes_at: string };

export async function getOrderingEvent(db: Db, eventId: string) {
  const { rows: [event] } = await db.query<OrderingEvent>(`
    SELECT e.id AS event_id, e.vendor_id, v.name AS vendor_name, e.service_date, e.slot,
      s.start_time, s.end_time, l.name AS location_name,
      (e.service_date + s.end_time::time) AT TIME ZONE 'Asia/Taipei' AS closes_at
    FROM events e
    JOIN vendors v ON v.id = e.vendor_id
    JOIN locations l ON l.id = e.location_id
    JOIN slots s ON s.id = e.slot
    WHERE e.id = $1
  `, [eventId]);
  return event;
}

export function orderServiceDate(date: string | string[] | undefined) {
  return typeof date === "string" && z.iso.date().safeParse(date).success
    ? date : new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date());
}
