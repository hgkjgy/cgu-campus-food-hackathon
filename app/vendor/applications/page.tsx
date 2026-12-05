import Link from "next/link";
import { cookies } from "next/headers";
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
  // 每週空位、自家申請與場次都由 getVendorDemoData 讀資料庫；邀請回覆存於資料庫。
  const [workspace, { date }] = await Promise.all([
    getVendorDemoData({ cookies: await cookies() }),
    searchParams,
  ]);
  const invitationResponses = workspace
    ? await listResponsesFor(workspace.invitations.map(({ id }) => id)).catch(() => [])
    : [];
  const requestedDay = workspace?.calendar.find((day) => day.service_date === date);
  const eventIds = new Map(workspace?.events.map(({ application_id, id }) => [application_id, id]));
  return (
    <VendorShell activePage="applications">
      <div className="page-intro">
        <div>
          <h1>進駐行事曆</h1>
          <p className="page-lead">查看自家進駐、申請進度及午晚餐空位，並回覆校方邀請。</p>
        </div>
        <span className="status-pill"><span className="status-dot" />展示資料</span>
      </div>
      {workspace ? (
        <VendorApplications
          key={requestedDay?.service_date}
          initialDate={requestedDay?.service_date ?? workspace.reference_date}
          referenceDate={workspace.reference_date}
          calendar={workspace.calendar}
          applications={workspace.applications.map((application) => ({
            ...application,
            event_id: eventIds.get(application.id),
          }))}
        >
          <VendorInvitations invitations={workspace.invitations} initialResponses={invitationResponses} />
        </VendorApplications>
      ) : (
        <section className="vendor-profile-card">
          <p>請先登入餐車帳號查看進駐行事曆。</p>
          <Link className="btn btn-primary" href="/login">前往登入</Link>
        </section>
      )}
    </VendorShell>
  );
}
