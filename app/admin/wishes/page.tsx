import AdminShell from "../../../frontend/src/features/admin/AdminShell";
import Wishes from "../../../frontend/src/features/admin/Wishes";

export const metadata = { title: "許願排行｜校方工作台" };

export default async function Page({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  const demo = (await searchParams).demo === "1";
  return <AdminShell section="wishes" demo={demo}><Wishes demo={demo} /></AdminShell>;
}
