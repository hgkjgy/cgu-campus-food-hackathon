import { listEvents } from "../../../backend/features/events/service";
import { orderServiceDate } from "../../../backend/features/orders/ordering-events";
import { getDb } from "../../../backend/shared/db";
import { requirePageRole, studentLoginHref } from "../../../backend/shared/page-auth";
import { LiveStudentCalendar } from "../../../frontend/src/features/student/LiveStudentCalendar";

export default async function StudentCalendarRoute({ searchParams }: { searchParams: Promise<{ date?: string | string[] }> }) {
  const date = orderServiceDate((await searchParams).date);
  await requirePageRole("student", studentLoginHref(`/student/calendar?date=${date}`));
  const events = await listEvents(date).catch(() => null);
  const db = await getDb();
  const { rows } = await db.query<{ id: string; name: string }>("SELECT id, name FROM locations");
  const locations = Object.fromEntries(rows.map(row => [row.id, row.name]));
  const { rows: slots } = await db.query<{ id: string; start_time: string; end_time: string }>(
    "SELECT id, start_time::text, end_time::text FROM slots",
  );
  const slotTimes = Object.fromEntries(slots.map(slot => [slot.id, `${slot.start_time.slice(0, 5)}–${slot.end_time.slice(0, 5)}`]));
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date());
  return <LiveStudentCalendar date={date} today={today} events={events ?? []} locations={locations} slotTimes={slotTimes} failed={events === null} />;
}
