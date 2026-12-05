import { requirePageRole } from "../../../backend/shared/page-auth";
import AdminShell from "../../../frontend/src/features/admin/AdminShell";
import Events from "../../../frontend/src/features/admin/Events";

export const metadata = { title: "場次排程｜校方工作台" };

export default async function Page({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  await requirePageRole("admin", "/admin/login");
  const demo = (await searchParams).demo === "1";
  return <AdminShell section="events" demo={demo}><Events demo={demo} /></AdminShell>;
}
