"use client";

import { useEffect, useRef, useState } from "react";
import { confirmVendorPickup, fetchVendorOrders, StudentOrdersApiError, type StudentApiOrder } from "../student/student-orders-api";

import { VendorPrepList } from "./VendorPrepList";

type ListState = { orders: StudentApiOrder[]; error: string; loading: boolean };

export function VendorLiveOrders({ eventId }: { eventId: string }) {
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
  return <>
    {view.loading && <p role="status">正在載入訂單…</p>}
    {view.error && <p role="alert">{view.error}</p>}
    {notice && <p className="vendor-success" role="status">{notice}</p>}
    <section className="vendor-dashboard-card" aria-label="場次訂單">
      <div className="vendor-dashboard-card-head">
        <div><h2>場次訂單</h2>{!view.error && !view.loading && <p>{orderCount} 筆 · {portions} 份 · 預訂金額 NT$ {amount}</p>}</div>
        <button className="btn btn-outline" type="button" disabled={busy || view.loading} onClick={reload}>
          {view.error ? "重新載入" : "更新訂單"}
        </button>
      </div>
      {!view.error && !view.loading && !orderCount && <p>這個場次還沒有訂單。</p>}
      <div className="vendor-demo-orders">{view.orders.map(order => <div key={order.id}>
        <span><strong>訂單 {order.id}</strong><small>
          {order.items.map(item => `${item.item_name} × ${item.quantity}`).join("、")} · 預訂金額 NT$ {order.total_amount}
        </small></span>
        {order.status === "collected" ? <span className="vendor-order-status is-collected">已取餐</span>
          : <button type="button" className="btn btn-accept btn-sm" disabled={busy || view.loading} onClick={() => {
            setSelected(order);
            setPickupError("");
            dialog.current?.showModal();
          }}>確認取餐</button>}
      </div>)}</div>
      {!view.error && !view.loading && orderCount > 0 && <VendorPrepList orders={view.orders} />}
    </section>
    <dialog ref={dialog} className="vendor-modal" aria-labelledby="vendor-pickup-heading"
      onCancel={event => { if (busy) event.preventDefault(); }}>
      <button type="button" className="vendor-modal-close" aria-label="關閉" disabled={busy}
        onClick={() => dialog.current?.close()}>×</button>
      <h2 id="vendor-pickup-heading">確認取餐</h2>
      <p>訂單 {selected?.id} 的餐點已交給學生？</p>
      {pickupError && <p role="alert">{pickupError}</p>}
      <div className="vendor-modal-actions">
        <button className="btn btn-outline" type="button" disabled={busy} onClick={() => dialog.current?.close()}>取消</button>
        <button className="btn btn-primary" type="button" disabled={busy} onClick={() => void confirm()}>
          {busy ? "確認中…" : "確認"}
        </button>
      </div>
    </dialog>
  </>;
}
