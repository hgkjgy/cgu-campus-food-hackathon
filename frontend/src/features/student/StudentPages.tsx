import { StudentShell } from "./StudentShell";

import { MealWheel } from "./MealWheel";
import { TruckCard } from "./TruckCard";
import { trucks } from "./truck-profiles";

export function CalendarPage() {
  return (
    <StudentShell activePage="calendar" campusPreview>
      <header className="lunch-poster">
        <div className="lunch-poster-copy">
          <time dateTime="2026-12">2026 年 12 月</time>
          <h1>餐車行事曆</h1>
          <p>選一個日期，看看今天有哪些餐車在校園裡。</p>
        </div>
      </header>
      <section className="calendar-card compact-week">
        <div className="week-dates">
        <div className="calendar-toolbar"><div><p className="section-overline">本週日期</p><h2>2026 年 12 月</h2></div><div className="calendar-controls"><button type="button" className="round-button" aria-label="上個月">‹</button><button type="button" className="round-button" aria-label="下個月">›</button></div></div>
        <div className="date-strip" aria-label="日期選擇"><div className="date-option"><small>五</small><strong>4</strong></div><div className="date-option is-selected"><small>六</small><strong>5</strong><span>今天</span></div><div className="date-option"><small>日</small><strong>6</strong></div><div className="date-option"><small>一</small><strong>7</strong></div><div className="date-option"><small>二</small><strong>8</strong></div><div className="date-option date-option-muted"><small>三</small><strong>9</strong></div></div>
        </div>
        <div className="week-wheel"><MealWheel trucks={trucks} /></div>
      </section>
      <div className="content-heading"><div><p className="section-overline">2026 / 12 / 05・星期六</p><h2>今日進駐</h2></div><div className="calendar-status"><span>{trucks.filter(truck => truck.eventId).length} 個場次 · {trucks.filter(truck => !truck.eventId).length} 台展示餐車</span><small>晚餐 17:00–20:00 尚無餐車</small></div></div>
      <section className="event-list">
        {trucks.map(truck => <TruckCard key={truck.slug} truck={truck} />)}
      </section>
    </StudentShell>
  );
}

export function OrdersPage() {
  return (
    <StudentShell activePage="orders">
      <div className="page-intro"><div><p className="eyebrow">STUDENT / ORDERS</p><h1>我的訂單</h1><p className="page-lead">追蹤預訂、取餐狀態，並在取餐後留下你的體驗。</p></div><span className="status-pill"><span className="status-dot" />2 筆訂單</span></div>
      <section className="order-tabs"><button type="button" className="order-tab is-active">全部 <span>2</span></button><button type="button" className="order-tab">待取餐 <span>1</span></button><button type="button" className="order-tab">已取餐 <span>1</span></button></section>
      <section className="orders-list"><OrderCard id="order_002" date="2026/12/05・10:05" vendor="測試餐車甲" item="招牌餐盒 × 2" amount="NT$ 160" status="reserved" /><OrderCard id="order_001" date="2026/12/05・10:00" vendor="測試餐車甲" item="招牌餐盒 × 1" amount="NT$ 80" status="collected" /></section>
      <section className="review-guide"><span className="guide-icon">★</span><div><strong>吃完記得分享心得</strong><p>已取餐的訂單可以留下 1–5 星評價，幫助下一位同學選擇餐點。</p></div><button type="button" className="btn btn-secondary">了解評論</button></section>
    </StudentShell>
  );
}

function OrderCard({ id, date, vendor, item, amount, status }: { id: string; date: string; vendor: string; item: string; amount: string; status: string }) {
  const collected = status === "collected";
  return <article className={`order-card ${collected ? "order-card-collected" : ""}`}><div className="order-card-head"><div><span className="order-id">{id}</span><span className="order-date">{date}</span></div><span className={`order-status ${collected ? "status-collected" : "status-reserved"}`}><span />{collected ? "已取餐" : "待取餐"}</span></div><div className="order-card-content"><div className="order-thumb">🍱</div><div className="order-detail"><h3>{vendor}</h3><p>{item}</p><strong>{amount}</strong></div><div className="order-card-action">{collected ? <><span className="reviewed-label">✓ 已評論</span><button type="button" className="text-link-button">查看評論</button></> : <><span className="pickup-note">請於午餐時段取餐</span><button type="button" className="btn btn-primary btn-small">查看訂單</button></>}</div></div></article>;
}
