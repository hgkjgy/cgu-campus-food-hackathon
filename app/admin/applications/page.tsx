import { requirePageRole } from "../../../backend/shared/page-auth";
import AdminShell from "../../../frontend/src/features/admin/AdminShell";
import Applications from "../../../frontend/src/features/admin/Applications";

export const metadata = { title: "進駐申請審核｜校方工作台" };

export default async function Page({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  await requirePageRole("admin", "/admin/login");
  const demo = (await searchParams).demo === "1";
  return <AdminShell section="applications" demo={demo}><Applications demo={demo} /></AdminShell>;
}
