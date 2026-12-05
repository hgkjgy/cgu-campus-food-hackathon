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
  const figure = (value: string) => report ? value : view.loading ? "…" : "—";
  return <section className="vendor-event-report" aria-label="場次統計">
    <div className="vendor-stat-grid vendor-order-summary">
      <div className="vendor-stat-card">
        <span className="vendor-stat-top"><span>訂單筆數</span><b className="vendor-stat-icon vendor-stat-icon-info">單</b></span>
        <strong>{figure(String(report?.order_count))}</strong><small>本場次成功預訂</small>
      </div>
      <div className="vendor-stat-card">
        <span className="vendor-stat-top"><span>餐點份數</span><b className="vendor-stat-icon vendor-stat-icon-success">份</b></span>
        <strong>{figure(String(report?.portion_count))}</strong><small>待取餐與已取餐合計</small>
      </div>
      <div className="vendor-stat-card">
        <span className="vendor-stat-top"><span>預訂金額</span><b className="vendor-stat-icon vendor-stat-icon-primary">$</b></span>
        <strong>{figure(`NT$ ${report?.total_amount}`)}</strong><small>依下單時價格計算</small>
      </div>
    </div>
    <div className="vendor-dashboard-card">
      <div className="vendor-dashboard-card-head">
        <div><h2>單品統計</h2><p>依下單當時的餐點名稱與單價分組</p></div>
        <button className="btn btn-outline" type="button" disabled={view.loading} onClick={reload}>
          {view.error ? "重新載入" : "更新統計"}
        </button>
      </div>
      {view.loading && <p role="status">正在載入統計…</p>}
      {view.error && <p role="alert">{view.error}</p>}
      {report && !view.loading && !report.items.length && <p>這個場次還沒有訂單，目前是 0 筆、0 份、預訂金額 NT$ 0。</p>}
      {report && report.items.length > 0 && <div className="vendor-demo-orders">
        {report.items.map(item => <div key={`${item.menu_item_id}|${item.item_name}|${item.unit_price}`}>
          <span><strong>{item.item_name}</strong><small>下單時單價 NT$ {item.unit_price} × {item.quantity} 份</small></span>
          <span className="vendor-order-status is-collected">預訂金額 NT$ {item.total_amount}</span>
        </div>)}
      </div>}
    </div>
  </section>;
}
