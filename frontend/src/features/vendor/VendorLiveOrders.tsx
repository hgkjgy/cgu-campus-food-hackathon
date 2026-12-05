"use client";

import { useEffect, useRef, useState } from "react";
import { confirmVendorPickup, fetchVendorOrders, StudentOrdersApiError, type StudentApiOrder } from "../student/student-orders-api";

import { VendorPrepList } from "./VendorPrepList";

type ListState = { orders: StudentApiOrder[]; error: string; loading: boolean };
type StatusFilter = "all" | StudentApiOrder["status"];

const amountFormat = new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 0 });
const formatAmount = (value: number) => `NT$ ${amountFormat.format(value)}`;
const orderTimeFormat = new Intl.DateTimeFormat("zh-TW", {
  timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

/** studentNames 由頁面伺服端以同一資料庫的訂單資料提供（order_id → 學生姓名），只用於顯示。 */
export function VendorLiveOrders({ eventId, studentNames = {} }: { eventId: string; studentNames?: Record<string, string> }) {
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [view, setView] = useState<ListState>({ orders: [], error: "", loading: true });
  const [retry, setRetry] = useState(0);
  const [selected, setSelected] = useState<StudentApiOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [pickupError, setPickupError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetchVendorOrders(eventId, controller.signal).then(orders => {
      if (!controller.signal.aborted) setView({ orders, error: "", loading: false });
    }).catch(error => {
      if (!controller.signal.aborted) setView({
        orders: [], error: error instanceof Error ? error.message : "訂單載入失敗。", loading: false,
      });
    });
    return () => controller.abort();
  }, [eventId, retry]);

  function reload() {
    setView(previous => ({ ...previous, loading: true, error: "" }));
    setRetry(count => count + 1);
  }

  async function confirm() {
    if (!selected || busy) return;
    setBusy(true);
    setPickupError("");
    setNotice("");
    try {
      const updated = await confirmVendorPickup(selected.id);
      setView(previous => ({ ...previous, orders: previous.orders.map(order => order.id === updated.id ? updated : order) }));
      setNotice(`訂單 ${updated.id} 已確認取餐。`);
      dialog.current?.close();
    } catch (error) {
      if (error instanceof StudentOrdersApiError && error.code === "INVALID_ORDER_STATUS") {
        dialog.current?.close();
        setNotice("這筆訂單已確認取餐，正在更新列表。");
        reload();
      } else {
        setPickupError(error instanceof Error ? error.message : "確認取餐失敗，請重試。");
      }
    } finally {
      setBusy(false);
    }
  }

  const orderCount = view.orders.length;
  const portions = view.orders.flatMap(order => order.items).reduce((sum, item) => sum + item.quantity, 0);
  const amount = view.orders.reduce((sum, order) => sum + order.total_amount, 0);
  const reservedCount = view.orders.filter(order => order.status === "reserved").length;
  const collectedCount = orderCount - reservedCount;
  const ready = !view.error && !view.loading;
  const figure = (value: string) => ready ? value : view.loading ? "…" : "—";
  const visibleOrders = filter === "all" ? view.orders : view.orders.filter(order => order.status === filter);
  const filters: { value: StatusFilter; label: string; count: number }[] = [
    { value: "all", label: "全部", count: orderCount },
    { value: "reserved", label: "待取餐", count: reservedCount },
    { value: "collected", label: "已取餐", count: collectedCount },
  ];
  const stats = [
    { label: "訂單數", value: figure(String(orderCount)), icon: "單", tone: "info", note: "本場次成功預訂" },
    { label: "餐點份數", value: figure(String(portions)), icon: "份", tone: "success", note: "待取餐與已取餐合計" },
    { label: "預訂金額", value: figure(formatAmount(amount)), icon: "$", tone: "primary", note: "依下單時價格計算" },
    { label: "待取餐", value: figure(String(reservedCount)), icon: "取", tone: "warning", note: `已取餐 ${ready ? collectedCount : "—"} 筆` },
  ];
  return <>
    {notice && <p className="vendor-success vendor-orders-notice" role="status">{notice}</p>}
    <section className="vendor-stat-grid vendor-order-summary" aria-label="場次訂單摘要">
      {stats.map(stat => (
        <div className="vendor-stat-card" key={stat.label}>
          <span className="vendor-stat-top">
            <span>{stat.label}</span>
            <b className={`vendor-stat-icon vendor-stat-icon-${stat.tone}`} aria-hidden="true">{stat.icon}</b>
          </span>
          <strong>{stat.value}</strong>
          <small>{stat.note}</small>
        </div>
      ))}
    </section>
    <div className="vendor-live-grid">
      <section className="vendor-dashboard-card vendor-live-orders" aria-labelledby="vendor-live-orders-title">
        <div className="vendor-dashboard-card-head">
          <div>
            <h2 id="vendor-live-orders-title">場次訂單 <span className="vendor-count-pill">{ready ? orderCount : "…"}</span></h2>
            <p>學生到場出示訂單後，確認餐點交付再按「確認取餐」。</p>
          </div>
          <button className="btn btn-outline btn-sm" type="button" disabled={busy || view.loading} onClick={reload}>
            {view.error ? "重新載入" : "更新訂單"}
          </button>
        </div>
        {ready && orderCount > 0 && <div className="vendor-order-filters" role="group" aria-label="訂單狀態">
          {filters.map(item => (
            <button key={item.value} type="button" aria-pressed={filter === item.value}
              className={filter === item.value ? "vendor-order-filter is-active" : "vendor-order-filter"}
              onClick={() => setFilter(item.value)}>
              {item.label}<span>{item.count}</span>
            </button>
          ))}
        </div>}
        {view.loading && <p className="vendor-orders-empty vendor-orders-loading" role="status">正在載入訂單…</p>}
        {view.error && <p className="vendor-alert" role="alert">{view.error}</p>}
        {ready && !orderCount && <div className="vendor-empty-state">
          <b aria-hidden="true">單</b>
          <strong>這個場次還沒有訂單</strong>
          <small>學生預訂後會出現在這裡，可按「更新訂單」重新整理。</small>
        </div>}
        {ready && orderCount > 0 && !visibleOrders.length && <div className="vendor-empty-state">
          <b aria-hidden="true">空</b>
          <strong>這個狀態沒有訂單</strong>
          <small>切換其他狀態查看。</small>
        </div>}
        {visibleOrders.length > 0 && <ul className="vendor-live-order-list">{visibleOrders.map(order => {
          const studentName = studentNames[order.id];
          return <li key={order.id} className={order.status === "collected" ? "vendor-live-order is-collected" : "vendor-live-order"}>
            <span className="vendor-live-order-avatar" aria-hidden="true">{(studentName ?? "學").slice(0, 1)}</span>
            <div className="vendor-live-order-main">
              <strong>{studentName ?? "學生"}</strong>
              <small>訂單 #{order.id}・下單 {orderTimeFormat.format(new Date(order.created_at))}</small>
              <ul className="vendor-live-order-items">
                {order.items.map(item => <li key={`${item.menu_item_id}-${item.unit_price}`}>
                  <span>{item.item_name}</span><b>× {item.quantity}</b>
                </li>)}
              </ul>
            </div>
            <div className="vendor-live-order-side">
              <strong>{formatAmount(order.total_amount)}</strong>
              <span className={order.status === "collected" ? "vendor-order-status is-collected" : "vendor-order-status"}>
                {order.status === "collected" ? "已取餐" : "待取餐"}
              </span>
              {order.status !== "collected" && <button type="button" className="btn btn-accept btn-sm" disabled={busy || view.loading} onClick={() => {
                setSelected(order);
                setPickupError("");
                dialog.current?.showModal();
              }}>確認取餐</button>}
            </div>
          </li>;
        })}</ul>}
      </section>
      <aside className="vendor-dashboard-card vendor-live-prep" aria-labelledby="vendor-live-prep-title">
        <div className="vendor-dashboard-card-head">
          <div>
            <h2 id="vendor-live-prep-title">備餐清單</h2>
            <p>依餐點加總，只計待取餐份數為待製作。</p>
          </div>
        </div>
        {ready && orderCount > 0 ? <VendorPrepList orders={view.orders} />
          : <p className="vendor-orders-empty">{view.loading ? "正在整理備餐清單…" : "目前沒有需要準備的餐點。"}</p>}
      </aside>
    </div>
    <dialog ref={dialog} className="vendor-modal" aria-labelledby="vendor-pickup-heading"
      onCancel={event => { if (busy) event.preventDefault(); }}>
      <button type="button" className="vendor-modal-close" aria-label="關閉" disabled={busy}
        onClick={() => dialog.current?.close()}>×</button>
      <h2 id="vendor-pickup-heading">確認取餐</h2>
      <p>訂單 {selected?.id}{selected && studentNames[selected.id] ? `（${studentNames[selected.id]}）` : ""} 的餐點已交給學生？</p>
      {pickupError && <p className="vendor-form-error" role="alert">{pickupError}</p>}
      <div className="vendor-modal-actions">
        <button className="btn btn-outline" type="button" disabled={busy} onClick={() => dialog.current?.close()}>取消</button>
        <button className="btn btn-primary" type="button" disabled={busy} onClick={() => void confirm()}>
          {busy ? "確認中…" : "確認"}
        </button>
      </div>
    </dialog>
  </>;
}
