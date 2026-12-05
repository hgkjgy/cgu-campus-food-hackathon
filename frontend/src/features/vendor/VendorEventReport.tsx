"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { expectedReportSchema, type ExpectedReport } from "../../../../contract";

type ReportState = { report: ExpectedReport | null; error: string; loading: boolean };

const errorSchema = z.object({ error: z.object({ message: z.string() }) });

async function fetchEventReport(eventId: string, signal: AbortSignal): Promise<ExpectedReport> {
  const response = await fetch(`/api/reports/events/${encodeURIComponent(eventId)}`, {
    credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" }, signal,
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const parsed = errorSchema.safeParse(payload);
    throw new Error(parsed.success ? parsed.data.error.message : "統計載入失敗，請重試。");
  }
  const parsed = z.object({ data: expectedReportSchema }).safeParse(payload);
  if (!parsed.success) throw new Error("統計服務回傳格式不符合約定。");
  return parsed.data.data;
}

/** 場次統計摘要：數字全部來自 GET /api/reports/events/{event_id}，reserved 與 collected 都算預訂。 */
export function VendorEventReport({ eventId }: { eventId: string }) {
  const [view, setView] = useState<ReportState>({ report: null, error: "", loading: true });
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchEventReport(eventId, controller.signal).then(report => {
      if (!controller.signal.aborted) setView({ report, error: "", loading: false });
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setView({
        report: null, error: error instanceof Error ? error.message : "統計載入失敗，請重試。", loading: false,
      });
    });
    return () => controller.abort();
  }, [eventId, retry]);

  function reload() {
    setView(previous => ({ ...previous, loading: true, error: "" }));
    setRetry(count => count + 1);
  }

  const { report } = view;
  // 訂單數、份數與金額的卡片由 VendorLiveOrders 顯示；這裡呈現統計 API 的單品分組與合計。
  return <section className="vendor-dashboard-card vendor-event-report" aria-label="場次統計">
    <div className="vendor-dashboard-card-head">
      <div>
        <h2>單品統計</h2>
        <p>依下單當時的餐點名稱與單價分組，待取餐與已取餐都計入預訂。</p>
      </div>
      <button className="btn btn-outline btn-sm" type="button" disabled={view.loading} onClick={reload}>
        {view.error ? "重新載入" : "更新統計"}
      </button>
    </div>
    {view.loading && <p className="vendor-orders-empty vendor-orders-loading" role="status">正在載入統計…</p>}
    {view.error && <p className="vendor-alert" role="alert">{view.error}</p>}
    {report && !view.loading && !report.items.length && <div className="vendor-empty-state">
      <b aria-hidden="true">0</b>
      <strong>這個場次還沒有訂單</strong>
      <small>目前是 0 筆、0 份、預訂金額 NT$ 0。</small>
    </div>}
    {report && !view.loading && report.items.length > 0 && <table className="vendor-report-table">
      <thead><tr><th scope="col">餐點</th><th scope="col">下單時單價</th><th scope="col">份數</th><th scope="col">預訂金額</th></tr></thead>
      <tbody>
        {report.items.map(item => <tr key={`${item.menu_item_id}|${item.item_name}|${item.unit_price}`}>
          <th scope="row">{item.item_name}</th>
          <td>NT$ {item.unit_price}</td>
          <td>{item.quantity}</td>
          <td>NT$ {item.total_amount}</td>
        </tr>)}
      </tbody>
      <tfoot><tr>
        <th scope="row">合計（{report.order_count} 筆訂單）</th>
        <td />
        <td>{report.portion_count}</td>
        <td>NT$ {report.total_amount}</td>
      </tr></tfoot>
    </table>}
  </section>;
}
