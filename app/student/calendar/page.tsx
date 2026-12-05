import { cookies } from "next/headers";
import { listEvents } from "../../../backend/features/events/service";
import { orderServiceDate } from "../../../backend/features/orders/ordering-events";
import { getOrderDevelopmentUser, isOrderDevelopmentAuthEnabled } from "../../../backend/shared/auth";
import { LiveStudentCalendar } from "../../../frontend/src/features/student/LiveStudentCalendar";
import { CalendarPage } from "../../../frontend/src/features/student/StudentPages";

export default async function StudentCalendarRoute({ searchParams }: { searchParams: Promise<{ date?: string | string[] }> }) {
  if (!isOrderDevelopmentAuthEnabled()) return <CalendarPage />;
  const date = orderServiceDate((await searchParams).date);
  const signedIn = getOrderDevelopmentUser(await cookies())?.role === "student";
  const events = signedIn ? await listEvents(date).catch(() => null) : [];
  return <LiveStudentCalendar date={date} events={events ?? []} signedIn={signedIn} failed={events === null} />;
}
