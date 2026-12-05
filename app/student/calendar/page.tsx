import { listEvents } from "../../../backend/features/events/service";
import { orderServiceDate } from "../../../backend/features/orders/ordering-events";
import { requirePageRole, studentLoginHref } from "../../../backend/shared/page-auth";
import { LiveStudentCalendar } from "../../../frontend/src/features/student/LiveStudentCalendar";

export default async function StudentCalendarRoute({ searchParams }: { searchParams: Promise<{ date?: string | string[] }> }) {
  const date = orderServiceDate((await searchParams).date);
  await requirePageRole("student", studentLoginHref(`/student/calendar?date=${date}`));
  const events = await listEvents(date).catch(() => null);
  return <LiveStudentCalendar date={date} events={events ?? []} signedIn failed={events === null} />;
}
