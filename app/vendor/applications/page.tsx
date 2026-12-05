import Link from "next/link";
import { cookies } from "next/headers";
import { getApplicationOptions } from "../../../backend/features/applications/service";
import { getVendorDemoData } from "../../../backend/features/vendors/demo-workspace";
import { listResponsesFor } from "../../../backend/features/vendors/invitations";
import { VendorApplications } from "../../../frontend/src/features/vendor/VendorApplications";
import { VendorInvitations } from "../../../frontend/src/features/vendor/VendorInvitations";
import { VendorShell } from "../../../frontend/src/features/vendor/VendorShell";
import "../../../frontend/src/features/vendor/vendor-applications.css";

export const dynamic = "force-dynamic";

export default async function VendorApplicationsPage({
  searchParams,
}: { searchParams: Promise<{ date?: string | string[] }> }) {
  const { date } = await searchParams;
  // 登入檢查與校方邀請沿用展示工作區；場地、時段與申請清單來自資料庫與 API；邀請回覆存於資料庫。
  const workspace = await getVendorDemoData({ cookies: await cookies() });
  const options = workspace ? await getApplicationOptions() : null;
  const invitationResponses = workspace
    ? await listResponsesFor(workspace.invitations.map(({ id }) => id)).catch(() => [])
    : [];
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date());
  return (
    <VendorShell activePage="applications">
      <div className="page-intro">
        <div>
          <h1>進駐行事曆</h1>
          <p className="page-lead">送出進駐申請，查看自家申請的審核進度，並回覆校方邀請。</p>
        </div>
      </div>
      {workspace && options ? (
        <>
          <VendorApplications
            today={today}
            initialDate={typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= today ? date : today}
            locations={options.locations}
            slots={options.slots}
          />
          <VendorInvitations invitations={workspace.invitations} initialResponses={invitationResponses} />
        </>
      ) : (
        <section className="vendor-profile-card">
          <p>請先登入餐車帳號查看進駐行事曆。</p>
          <Link className="btn btn-primary" href="/login">前往登入</Link>
        </section>
      )}
    </VendorShell>
  );
}
