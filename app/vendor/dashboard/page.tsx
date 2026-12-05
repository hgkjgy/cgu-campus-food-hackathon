import { cookies } from "next/headers";
import { getVendorDemoData } from "../../../backend/features/vendors/demo-workspace";
import { listResponsesFor } from "../../../backend/features/vendors/invitations";
import { VendorDashboard } from "../../../frontend/src/features/vendor/VendorDashboard";

export const dynamic = "force-dynamic";

export default async function VendorDashboardPage({ searchParams }: { searchParams: Promise<{ week?: string | string[] }> }) {
  const [data, { week }] = await Promise.all([getVendorDemoData({ cookies: await cookies() }), searchParams]);
  const offset = typeof week === "string" && /^-?\d{1,2}$/.test(week) ? Number(week) : 0;
  // 待辦只計尚未回覆的校方邀請
  const answered = new Set(data
    ? (await listResponsesFor(data.invitations.map(({ id }) => id)).catch(() => [])).map(row => row.invitation_id)
    : []);
  const pendingData = data && { ...data, invitations: data.invitations.filter(({ id }) => !answered.has(id)) };
  return <VendorDashboard data={pendingData} weekOffset={offset} />;
}
