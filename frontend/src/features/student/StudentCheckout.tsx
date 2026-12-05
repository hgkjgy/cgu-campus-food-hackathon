"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import type { MenuItem } from "../../../../contract";
import { createStudentOrder, StudentOrdersApiError, type StudentApiOrder } from "./student-orders-api";
import "./student-order-flow.css";

export function StudentCheckout({ eventId, menu, closed }: {
  eventId: string;
  menu: MenuItem[];
  closed: boolean;
}) {
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [order, setOrder] = useState<StudentApiOrder | null>(null);
  const selected = menu.map(item => ({ ...item, quantity: quantities[item.id] ?? 0 })).filter(item => item.quantity > 0);
  const total = selected.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected.length || closed || busy || uncertain || order) return;
    setBusy(true);
    setError("");
    try {
      setOrder(await createStudentOrder(eventId, selected.map(item => ({ menu_item_id: item.id, quantity: item.quantity }))));
      setQuantities({});
    } catch (cause) {
      const unknownResult = cause instanceof StudentOrdersApiError
        && (cause.status === 0 || cause.status >= 500 || cause.code === "INVALID_RESPONSE");
      setUncertain(unknownResult);
      setError(unknownResult ? "這次預訂結果未確認，請先到「我的訂單」查詢。" :
        cause instanceof Error ? cause.message : "無法預訂餐點，請重試。");
    } finally {
      setBusy(false);
    }
  }

  if (order) return <section className="calendar-card" aria-label="預訂結果">
    <h2>預訂成功</h2>
    <p role="status">訂單 {order.id} · 預訂金額 NT$ {order.total_amount}</p>
    <div className="flow-actions">
      <Link className="btn btn-primary" href={`/student/orders#order-${encodeURIComponent(order.id)}`}>前往我的訂單</Link>
      <Link className="btn btn-outline" href="/student/calendar">返回行事曆</Link>
    </div>
  </section>;

  return <form className="calendar-card" onSubmit={submit}>
    <h2>選擇餐點</h2>
    {!menu.length && <p>這個場次尚無已上架餐點。</p>}
    {closed && <p role="status">此場次已結束預訂。</p>}
    {menu.length > 0 && <ul className="flow-list">{menu.map(item => {
      const quantity = quantities[item.id] ?? 0;
      const locked = closed || busy || uncertain;
      return <li key={item.id}>
        <div className="dish-copy"><h3>{item.name}</h3><p>NT$ {item.unit_price}</p></div>
        <div className="flow-stepper" role="group" aria-label={`${item.name}份數`}>
          <button type="button" className="btn btn-outline" disabled={locked || quantity === 0} aria-label={`減少${item.name}`}
            onClick={() => setQuantities(current => ({ ...current, [item.id]: Math.max(0, (current[item.id] ?? 0) - 1) }))}>−</button>
          <output aria-label={`${item.name}已選份數`}>{quantity}</output>
          <button type="button" className="btn btn-outline" disabled={locked} aria-label={`增加${item.name}`}
            onClick={() => setQuantities(current => ({ ...current, [item.id]: (current[item.id] ?? 0) + 1 }))}>＋</button>
        </div>
      </li>;
    })}</ul>}
    <p>預訂金額 NT$ {total}</p>
    {error && <p role="alert">{error}</p>}
    {(uncertain || error) && <Link className="btn btn-outline" href="/student/orders">查詢我的訂單</Link>}
    {uncertain && <button className="btn btn-outline" type="button" onClick={() => {
      setUncertain(false);
      setError("");
    }}>確認查無訂單，返回選餐</button>}
    <button className="btn btn-primary" type="submit" disabled={!selected.length || closed || busy || uncertain}>
      {busy ? "送出中…" : "確認預訂"}
    </button>
  </form>;
}
