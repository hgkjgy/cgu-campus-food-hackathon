import { StudentLogin } from "../../../frontend/src/features/student/StudentLogin";

export default async function StudentLoginPage({ searchParams }: { searchParams: Promise<{ returnTo?: string | string[] }> }) {
  const { returnTo } = await searchParams;
  const allowed = /^\/student\/(?:orders(?:\/history)?|calendar(?:\?date=\d{4}-\d{2}-\d{2})?|events\/(?:[\w-]|%[\dA-Fa-f]{2})+|wishes(?:\/trucks)?(?:#[\w-]+)?|trucks\/[\w-]+#menu)$/;
  const destination = typeof returnTo === "string" && allowed.test(returnTo) ? returnTo : "/student/calendar";
  return <StudentLogin destination={destination} replayIntroOnReload={returnTo === undefined} />;
}
