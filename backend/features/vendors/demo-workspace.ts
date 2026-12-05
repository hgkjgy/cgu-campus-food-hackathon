import { z } from "zod";
import { applicationStatusSchema, demoDataSchema, orderStatusSchema, slotSchema } from "../../../contract";
import demoDataJson from "../../../data/demo-data.json";
import invitationDataJson from "../../../data/demo-invitations.json";
import { developmentAuthProvider, type AuthProvider } from "../../shared/auth";
import { getDb } from "../../shared/db";

const data = demoDataSchema.parse(demoDataJson);
export const invitations = z.array(z.strictObject({
  id: z.string().min(1),
  vendor_id: z.string().min(1),
  location_id: z.string().min(1),
  service_date: z.iso.date(),
  slot: slotSchema,
  message: z.string().min(1),
})).parse(invitationDataJson);
const locations = new Map(data.locations.map(({ id, name }) => [id, name]));
const slots = new Map(data.slots.map((slot) => [slot.id, slot]));
const referenceDate = data.meta.reference_time.slice(0, 10);

function sortByDate<T extends { service_date: string }>(rows: T[]) {
  return rows.sort((a, b) => a.service_date.localeCompare(b.service_date));
}

const eventRowSchema = z.object({
  id: z.string(), application_id: z.string(), vendor_id: z.string(), location_id: z.string(),
  service_date: z.iso.date(), slot: slotSchema,
});
const applicationRowSchema = z.object({
  id: z.string(), location_id: z.string(), service_date: z.iso.date(), slot: slotSchema,
  status: applicationStatusSchema, reject_reason: z.string().nullable(),
});
const orderRowSchema = z.object({
  id: z.string(), event_id: z.string(), status: orderStatusSchema, total_amount: z.number().int(),
  created_at: z.string(), student_name: z.string(),
});
const orderItemRowSchema = z.object({
  order_id: z.string(), menu_item_id: z.string(), item_name: z.string(),
  unit_price: z.number().int(), quantity: z.number().int(),
});

function calendarDays(occupied: Set<string>, serviceDates: string[]) {
  const lastDate = [
    referenceDate,
    ...serviceDates,
    ...invitations.map((row) => row.service_date),
  ].sort().at(-1) ?? referenceDate;
  const date = new Date(`${referenceDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  const lastDay = new Date(`${lastDate}T00:00:00Z`);
  lastDay.setUTCDate(lastDay.getUTCDate() + ((7 - lastDay.getUTCDay()) % 7));

  const calendar = [];
  for (; date <= lastDay; date.setUTCDate(date.getUTCDate() + 1)) {
    const service_date = date.toISOString().slice(0, 10);
    const available_slots = service_date < referenceDate ? [] : data.locations.flatMap((location) =>
      data.slots.filter((slot) => (
        !occupied.has(`${location.id}/${service_date}/${slot.id}`) &&
        (service_date > referenceDate || slot.end_time > data.meta.reference_time.slice(11, 16))
      )).map(({ id, start_time, end_time }) => ({
        location_id: location.id, location_name: location.name, service_date, slot: id, start_time, end_time,
      })));
    calendar.push({ service_date, available_slots });
  }
  return calendar;
}

export async function getVendorDemoData(source: Parameters<AuthProvider["getCurrentUser"]>[0]) {
  const user = await developmentAuthProvider.getCurrentUser(source);
  if (user?.role !== "vendor") return null;
  const db = await getDb();
  const vendorResult = await db.query<{ id: string }>("SELECT id FROM vendors WHERE user_id = $1", [user.id]);
  const vendor = vendorResult.rows[0];
  if (!vendor) return null;

  // 空位要扣掉所有廠商的場次；回傳的場次、申請、訂單只留登入廠商自己的
  const [eventResult, applicationResult, lastApplicationResult, orderResult, itemResult] = await Promise.all([
    db.query("SELECT id, application_id, vendor_id, location_id, service_date, slot FROM events ORDER BY service_date, id"),
    db.query(
      `SELECT id, location_id, service_date, slot, status, reject_reason
       FROM applications WHERE vendor_id = $1 ORDER BY service_date, id`,
      [vendor.id],
    ),
    db.query<{ service_date: string | null }>("SELECT max(service_date) AS service_date FROM applications"),
    db.query(
      `SELECT o.id, o.event_id, o.status, o.total_amount, o.created_at, u.name AS student_name
       FROM orders o JOIN events e ON e.id = o.event_id JOIN users u ON u.id = o.student_id
       WHERE e.vendor_id = $1 ORDER BY o.created_at DESC, o.id`,
      [vendor.id],
    ),
    db.query(
      `SELECT oi.order_id, oi.menu_item_id, oi.item_name, oi.unit_price, oi.quantity
       FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN events e ON e.id = o.event_id
       WHERE e.vendor_id = $1 ORDER BY oi.id`,
      [vendor.id],
    ),
  ]);
  const allEvents = eventRowSchema.array().parse(eventResult.rows);
  const applications = applicationRowSchema.array().parse(applicationResult.rows);
  const orderItems = orderItemRowSchema.array().parse(itemResult.rows);
  const occupied = new Set(allEvents.map(({ location_id, service_date, slot }) =>
    `${location_id}/${service_date}/${slot}`));
  const lastApplicationDate = lastApplicationResult.rows[0]?.service_date;

  const events = allEvents
    .filter((event) => event.vendor_id === vendor.id)
    .map(({ id, application_id, location_id, service_date, slot }) => {
      const hours = slots.get(slot);
      return {
        id, application_id, location_id, service_date, slot,
        location_name: locations.get(location_id) ?? "未知場地",
        start_time: hours?.start_time ?? "",
        end_time: hours?.end_time ?? "",
      };
    });
  const orders = orderRowSchema.array().parse(orderResult.rows).map((order) => ({
    ...order,
    items: orderItems.filter((item) => item.order_id === order.id)
      .map(({ menu_item_id, item_name, unit_price, quantity }) => ({ menu_item_id, item_name, unit_price, quantity })),
  }));

  return {
    reference_date: referenceDate,
    reference_time: data.meta.reference_time,
    // 週行事曆每格要判斷狀態：所有場地與時段，以及被其他廠商占用的時段（不含廠商名稱）
    locations: data.locations.map(({ id, name }) => ({ id, name })),
    slot_definitions: data.slots.map(({ id, start_time, end_time }) => ({ id, start_time, end_time })),
    taken_slots: allEvents.filter((event) => event.vendor_id !== vendor.id)
      .map(({ location_id, service_date, slot }) => ({ location_id, service_date, slot })),
    calendar: calendarDays(occupied, lastApplicationDate ? [lastApplicationDate] : []),
    events,
    applications: applications.map((row) => ({
      ...row,
      location_name: locations.get(row.location_id) ?? "未知場地",
    })),
    invitations: sortByDate(invitations
      .filter((row) => row.vendor_id === vendor.id)
      .map(({ id, location_id, service_date, slot, message }) => ({
        id, location_id, service_date, slot, message,
        location_name: locations.get(location_id) ?? "未知場地",
      }))),
    menu_items: data.menu_items.filter((item) => item.vendor_id === vendor.id)
      .map(({ id, name, unit_price }) => ({ id, name, unit_price })),
    orders,
  };
}

export type VendorDemoWorkspace = NonNullable<Awaited<ReturnType<typeof getVendorDemoData>>>;
