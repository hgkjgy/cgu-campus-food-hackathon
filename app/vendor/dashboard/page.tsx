import { cookies } from "next/headers";
import { getVendorDemoData } from "../../../backend/features/vendors/demo-workspace";
import { VendorDashboard } from "../../../frontend/src/features/vendor/VendorDashboard";

export default async function VendorDashboardPage() {
  const data = await getVendorDemoData({ cookies: await cookies() });
  return <VendorDashboard data={data} />;
}
