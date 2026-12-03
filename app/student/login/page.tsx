import { StudentLogin } from "../../../frontend/src/features/student/StudentLogin";

export default async function StudentLoginPage({ searchParams }: { searchParams: Promise<{ returnTo?: string | string[] }> }) {
  const { returnTo } = await searchParams;
  const allowed = /^\/student\/(?:orders(?:\/history)?|wishes(?:\/trucks)?(?:#[\w-]+)?|trucks\/[\w-]+#menu)$/;
  return <StudentLogin destination={typeof returnTo === "string" && allowed.test(returnTo) ? returnTo : "/student/calendar"} />;
}
