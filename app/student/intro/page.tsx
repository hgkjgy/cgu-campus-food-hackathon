import { safeStudentReturnTo } from "../../../backend/shared/page-auth";
import { StudentEntryIntro } from "../../../frontend/src/features/student/StudentEntryIntro";

export default async function StudentIntroPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  return <StudentEntryIntro destination={safeStudentReturnTo(next) ?? "/student/calendar"} />;
}
