import Link from "next/link";
import { cookies } from "next/headers";
import { listEvents } from "../../../backend/features/events/service";
import { getOrderingEvent, orderServiceDate } from "../../../backend/features/orders/ordering-events";
import { getOrderDevelopmentUser, isOrderDevelopmentAuthEnabled } from "../../../backend/shared/auth";
import { getDb } from "../../../backend/shared/db";
import { VendorEventReport } from "../../../frontend/src/features/vendor/VendorEventReport";
import { VendorLiveOrders } from "../../../frontend/src/features/vendor/VendorLiveOrders";
import { VendorShell } from "../../../frontend/src/features/vendor/VendorShell";

export default async function VendorOrdersPage({ searchParams }: {
  searchParams: Promise<{ date?: string | string[]; event_id?: string | string[] }>;
}) {
  if (!isOrderDevelopmentAuthEnabled()) return <VendorOrdersPreview />;
  const user = getOrderDevelopmentUser(await cookies());
  if (user?.role !== "vendor") return <VendorShell activePage="orders">
    <Link className="btn btn-primary" href="/login">以廠商身分登入</Link>
  </VendorShell>;
  const query = await searchParams;
  const date = orderServiceDate(query.date);
  const db = await getDb();
  const { rows: [vendor] } = await db.query<{ id: string }>("SELECT id FROM vendors WHERE user_id = $1", [user.id]);
  const events = (await listEvents(date)).filter(event => event.vendor_id === vendor?.id);
  const selected = events.find(event => event.id === query.event_id) ?? events[0];
  const event = selected && await getOrderingEvent(db, selected.id);

  return <VendorShell activePage="orders">
    <section className="vendor-dashboard-card">
      <h1>訂單與取餐</h1>
      <form action="/vendor/orders" method="get">
        <label>選取場次日期 <input type="date" name="date" defaultValue={date} required /></label>{" "}
        <button className="btn btn-primary" type="submit">查詢場次</button>
      </form>
      {events.length > 1 && <nav aria-label="自家場次">{events.map(item => <Link className="btn btn-outline"
        key={item.id} href={{ pathname: "/vendor/orders", query: { date, event_id: item.id } }}
        aria-current={item.id === selected?.id ? "page" : undefined}>
        {item.slot === "lunch" ? "午餐" : "晚餐"} · {item.location_id}
      </Link>)}</nav>}
      {event ? <p>{event.service_date} · {event.location_name} · {event.start_time}–{event.end_time}</p>
        : <p>這天沒有自家已核准場次。</p>}
    </section>
    {event && <VendorEventReport key={`report-${event.event_id}`} eventId={event.event_id} />}
    {event && <VendorLiveOrders key={event.event_id} eventId={event.event_id} />}
  </VendorShell>;
}

function VendorOrdersPreview() {
  return <VendorShell activePage="orders"><div className="page-intro"><div><p className="eyebrow">訂單與取餐 / 03</p><h1>訂單與取餐</h1><p className="page-lead">選擇自家場次，查看每筆訂單、備餐份數與預訂金額。</p></div><span className="status-pill"><span className="status-dot" />展示資料</span></div><section className="vendor-stat-grid vendor-order-summary"><div className="vendor-stat-card"><span className="vendor-stat-top"><span>訂單筆數</span><b className="vendor-stat-icon vendor-stat-icon-info">單</b></span><strong>2</strong><small>本場次成功預訂</small></div><div className="vendor-stat-card"><span className="vendor-stat-top"><span>餐點份數</span><b className="vendor-stat-icon vendor-stat-icon-success">份</b></span><strong>3</strong><small>招牌餐盒共 3 份</small></div><div className="vendor-stat-card"><span className="vendor-stat-top"><span>預訂金額</span><b className="vendor-stat-icon vendor-stat-icon-primary">$</b></span><strong>NT$240</strong><small>依下單時價格計算</small></div></section><section className="vendor-dashboard-card"><div className="vendor-dashboard-card-head"><div><h2>明德樓・12/05 午餐</h2><p>11:00–14:00・共 2 筆訂單</p></div><span className="vendor-order-status">待備餐 1 筆</span></div><div className="vendor-demo-orders"><div><span><strong>#order_002</strong><small>招牌餐盒 × 2・預訂金額 NT$160</small></span><button className="btn btn-accept btn-sm" type="button">確認取餐</button></div><div><span><strong>#order_001</strong><small>招牌餐盒 × 1・預訂金額 NT$80</small></span><span className="vendor-order-status is-collected">已取餐</span></div></div></section></VendorShell>;
}
