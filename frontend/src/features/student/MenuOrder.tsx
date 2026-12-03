"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import { useStudentAction, useStudentDemo } from "./StudentDemo";
import type { TruckProfile } from "./truck-profiles";

export function MenuOrder({ menu, slug, children }: Pick<TruckProfile, "menu" | "slug"> & { children: ReactNode }) {
  const { cartFor, updateCart } = useStudentDemo();
  const requireStudent = useStudentAction();
  const { quantities, confirmed } = cartFor(slug);
  const selected = menu.map(item => ({ ...item, quantity: quantities[item.name] ?? 0 }))
    .filter(item => item.quantity > 0);
  const count = selected.reduce((sum, item) => sum + item.quantity, 0);
  const total = selected.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);

  function adjust(name: string, delta: number) {
    updateCart(slug, cart => ({
      ...cart, quantities: { ...cart.quantities, [name]: Math.max(0, (cart.quantities[name] ?? 0) + delta) },
    }));
  }

  return (
    <div className="order-workspace">
    <section id="menu" className="profile-menu-list">
      <header><h2>選擇餐點</h2><span>{menu.length} 道餐點</span></header>
      <ul className="pick-list">
        {menu.map(item => (
          <li key={item.name} className={quantities[item.name] ? "picked" : ""}>
            <Image className="dish-photo" src={item.photo} width={84} height={90} alt="" />
            <div className="dish-copy"><h3>{item.name}</h3><p>{item.description}</p></div>
            <strong>NT$ {item.unit_price}</strong>
            <div className="item-stepper" role="group" aria-label={item.name + "份數"}>
              <button disabled={confirmed || !quantities[item.name]} onClick={() => adjust(item.name, -1)} aria-label={"減少" + item.name}>−</button>
              <span>{quantities[item.name] ?? 0}</span>
              <button disabled={confirmed} onClick={() => adjust(item.name, 1)} aria-label={"增加" + item.name}>＋</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
      <section className="menu-ticket" aria-label="預訂摘要">
        <div className="ticket-heading"><h3>預訂摘要</h3><span>模擬預訂</span></div>
        {count > 0 ? <dl>{selected.map(item => (
          <div key={item.name}><dt>{item.name} <small>NT$ {item.unit_price} × {item.quantity} 份</small></dt><dd>NT$ {item.unit_price * item.quantity}</dd></div>
        ))}</dl> : <p>點餐點旁的「＋」加入預訂。</p>}
        <div className="ticket-bottom">
          <div aria-live="polite"><small>共 {count} 份 · 預訂金額</small><strong>NT$ {total}</strong></div>
          {confirmed ? <button className="btn btn-secondary" onClick={() => updateCart(slug, () => ({ confirmed: false, quantities: {} }))}>重新選餐</button>
            : <button className="btn btn-primary" disabled={!count} onClick={() => requireStudent(`/student/trucks/${slug}#menu`, () => updateCart(slug, cart => ({ ...cart, confirmed: true })))}>確認模擬預訂</button>}
        </div>
        {confirmed && <p role="status">模擬完成，共 {count} 份。此預覽不會建立取餐訂單。</p>}
      </section>
      {children}
    </div>
  );
}
