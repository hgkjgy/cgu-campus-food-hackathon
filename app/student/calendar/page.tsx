import { StudentCalendarApi } from "../../../frontend/src/features/student/StudentCalendarApi";
import { CalendarPage } from "../../../frontend/src/features/student/StudentPages";

export const dynamic = "force-dynamic";

export default function StudentCalendarRoute() {
  if (process.env.STUDENT_EVENTS_API_ENABLED !== "1") return <CalendarPage />;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date());
  return <StudentCalendarApi today={today} />;
}
