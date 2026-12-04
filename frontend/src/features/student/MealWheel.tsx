"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { TruckProfile } from "./truck-profiles";

const colors = ["#ffd47b","#b4d6be","#f4b095","#a2ced3","#ead2a3"];
export function MealWheel({ trucks }: { trucks: TruckProfile[] }) {
  const meals = trucks.filter(truck => truck.eventId).flatMap(truck =>
    truck.menu.map(item => ({ ...item, truck: truck.name, slug: truck.slug })));
  const [angle, setAngle] = useState(0);
  const [result, setResult] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  if (!meals.length) return null;
  const step = 360 / meals.length;
  const selected = result === null ? null : meals[result];
  function spin() {
    if (busy) return;
    const index = Math.floor(Math.random() * meals.length);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setResult(null);
    setBusy(true);
    setAngle(angle + (reduced ? 0 : 720) + (720-angle%360-(index+.5)*step)%360);
    timer.current = setTimeout(() => { setResult(index); setBusy(false); }, reduced ? 0 : 1300);
  }
  return <>
    <button type="button" className="meal-launch" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
      <span className="mini-dial" aria-hidden="true" />今天吃什麼？<span aria-hidden="true">↗</span>
    </button>
    <dialog ref={dialog} className="meal-popup" aria-labelledby="meal-wheel-title">
      <header><h2 id="meal-wheel-title">轉轉本日菜單</h2><button type="button" aria-label="關閉轉盤" onClick={() => dialog.current?.close()}>×</button></header>
    <div className="meal-game-body"><div className="meal-dial-frame" aria-hidden="true"><div className="meal-dial" style={{transform:"rotate("+angle+"deg)",background:"conic-gradient("+meals.map((_,i) => colors[i%colors.length]+" "+i*step+"deg "+(i+1)*step+"deg").join(",")+")"}}>
      {meals.map((meal,i) => <b key={meal.slug+meal.name} style={{transform:"rotate("+(i+.5)*step+"deg) translateY(-52px) rotate("+(-(i+.5)*step)+"deg)"}}>{i+1}</b>)}</div></div>
      <div><ol>{meals.map(meal => <li key={meal.slug+meal.name}>{meal.name}</li>)}</ol>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={spin}>{busy ? "抽選中…" : "幫我選一道"}</button>
      <p role="status">{selected && <>{selected.name} · NT$ {selected.unit_price}<br/>{selected.truck} <Link href={"/student/trucks/"+selected.slug}>查看菜單 →</Link></>}</p></div></div>
    </dialog>
  </>;
}
