import { z } from "zod";
import { demoDataSchema, slotSchema } from "../../../contract";
import demoDataJson from "../../../data/demo-data.json";
import invitationDataJson from "../../../data/demo-invitations.json";
import { developmentAuthProvider, type AuthProvider } from "../../shared/auth";

const data = demoDataSchema.parse(demoDataJson);
const invitations = z.array(z.strictObject({
  id: z.string().min(1),
  vendor_id: z.string().min(1),
  location_id: z.string().min(1),
  service_date: z.iso.date(),
  slot: slotSchema,
  message: z.string().min(1),
})).parse(invitationDataJson);
const locations = new Map(data.locations.map(({ id, name }) => [id, name]));
const slots = new Map(data.slots.map((slot) => [slot.id, slot]));
const users = new Map(data.users.map(({ id, name }) => [id, name]));
const referenceDate = data.meta.reference_time.slice(0, 10);

function sortByDate<T extends { service_date: string }>(rows: T[]) {
  return rows.sort((a, b) => a.service_date.localeCompare(b.service_date));
}

function calendarDays() {
  const occupied = new Set(data.events.map(({ location_id, service_date, slot }) =>
    `${location_id}/${service_date}/${slot}`));
  const lastDate = [
    referenceDate,
    ...data.applications.map((row) => row.service_date),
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

const calendar = calendarDays();

export async function getVendorDemoData(source: Parameters<AuthProvider["getCurrentUser"]>[0]) {
  const user = await developmentAuthProvider.getCurrentUser(source);
  if (user?.role !== "vendor") return null;
  const vendor = data.vendors.find((candidate) => candidate.user_id === user.id);
  if (!vendor) return null;

  const events = sortByDate(data.events
    .filter((event) => event.vendor_id === vendor.id)
    .map(({ id, application_id, location_id, service_date, slot }) => {
      const hours = slots.get(slot);
      return {
        id, application_id, location_id, service_date, slot,
        location_name: locations.get(location_id) ?? "未知場地",
        start_time: hours?.start_time ?? "",
        end_time: hours?.end_time ?? "",
      };
    }));
  const eventIds = new Set(events.map((event) => event.id));
  const orders = data.orders
    .filter((order) => eventIds.has(order.event_id))
    .map(({ id, event_id, student_id, status, total_amount, created_at }) => ({
      id, event_id, status, total_amount, created_at,
      student_name: users.get(student_id) ?? "展示學生",
      items: data.order_items.filter((item) => item.order_id === id)
        .map(({ menu_item_id, item_name, unit_price, quantity }) => ({ menu_item_id, item_name, unit_price, quantity })),
    }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  return {
    reference_date: referenceDate,
    calendar,
    events,
    applications: sortByDate(data.applications
      .filter((row) => row.vendor_id === vendor.id)
      .map(({ id, location_id, service_date, slot, status, reject_reason }) => ({
        id, location_id, service_date, slot, status, reject_reason,
        location_name: locations.get(location_id) ?? "未知場地",
      }))),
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
