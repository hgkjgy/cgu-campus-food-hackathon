import Link from "next/link";
import { cookies } from "next/headers";
import { getVendorDemoData, type VendorDemoWorkspace } from "../../../backend/features/vendors/demo-workspace";
import { listEvents } from "../../../backend/features/events/service";
import { getOrderingEvent, orderServiceDate } from "../../../backend/features/orders/ordering-events";
import { getDb } from "../../../backend/shared/db";
import { requirePageRole } from "../../../backend/shared/page-auth";
import { VendorEventReport } from "../../../frontend/src/features/vendor/VendorEventReport";
import { VendorLiveOrders } from "../../../frontend/src/features/vendor/VendorLiveOrders";
import { VendorPrepList } from "../../../frontend/src/features/vendor/VendorPrepList";
import type { Slot } from "../../../contract";
import { VendorShell } from "../../../frontend/src/features/vendor/VendorShell";

type Event = VendorDemoWorkspace["events"][number];
type Order = VendorDemoWorkspace["orders"][number];

const slotLabels: Record<Slot, string> = { lunch: "午餐", dinner: "晚餐" };
const amountFormat = new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 0 });
const formatAmount = (value: number) => `NT$ ${amountFormat.format(value)}`;
const orderTimeFormat = new Intl.DateTimeFormat("zh-TW", {
  timeZone: "Asia/Taipei", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

function summarizeOrders(orders: Order[]) {
  let portions = 0;
  let total = 0;
  for (const order of orders) {
    total += order.total_amount;
    for (const item of order.items) portions += item.quantity;
  }
  return { portions, total };
}

function OrderSession({ event, orders }: { event: Event; orders: Order[] }) {
  const sessionId = `vendor-orders-${event.id}`;
  const headingId = `${sessionId}-title`;
  const { portions, total } = summarizeOrders(orders);
  return (
    <section className="vendor-dashboard-card vendor-order-session" id={sessionId} aria-labelledby={headingId}>
      <div className="vendor-dashboard-card-head">
        <div>
          <h3 id={headingId}>{event.location_name}・{slotLabels[event.slot]}</h3>
          <p>{event.start_time}–{event.end_time}・{orders.length} 筆訂單・{portions} 份・{formatAmount(total)}</p>
        </div>
      </div>
      {orders.length === 0 ? <p className="vendor-orders-empty">這個場次還沒有學生預訂。</p> : (
        <div className="vendor-order-detail-grid">
          <div>
            <h4>訂單明細</h4>
            <div className="vendor-demo-orders">
              {orders.map(order => (
                <div key={order.id}>
                  <span>
                    <strong>#{order.id}・{order.student_name}</strong>
                    <small>下單 {orderTimeFormat.format(new Date(order.created_at))}</small>
                    {order.items.map(item => (
                      <small key={item.menu_item_id}>
                        {item.item_name} × {item.quantity}・單價 {formatAmount(item.unit_price)}
                      </small>
                    ))}
                    <small>預訂金額 {formatAmount(order.total_amount)}</small>
                  </span>
                  <span className={order.status === "collected" ? "vendor-order-status is-collected" : "vendor-order-status"}>
                    {order.status === "collected" ? "已取餐" : "待取餐"}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <VendorPrepList orders={orders} />
        </div>
      )}
    </section>
  );
}

export default async function VendorOrdersPage({ searchParams }: {
  searchParams: Promise<{ date?: string | string[]; event_id?: string | string[] }>;
}) {
  const user = await requirePageRole("vendor", "/login");
  const query = await searchParams;
  const date = orderServiceDate(query.date);
  const db = await getDb();
  const { rows: [vendor] } = await db.query<{ id: string }>("SELECT id FROM vendors WHERE user_id = $1", [user.id]);
  const events = (await listEvents(date)).filter(event => event.vendor_id === vendor?.id);
  const selected = events.find(event => event.id === query.event_id) ?? events[0];
  const event = selected && await getOrderingEvent(db, selected.id);

  // 當日各場次的訂單明細與備餐清單（資料庫資料，只含登入廠商自己的場次）
  const workspace = await getVendorDemoData({ cookies: await cookies() });
  const dayEvents = (workspace?.events.filter(item => item.service_date === date) ?? []).sort((first, second) =>
    first.start_time.localeCompare(second.start_time) || first.location_name.localeCompare(second.location_name, "zh-TW"));
  const dayEventIds = new Set(dayEvents.map(item => item.id));
  const dayOrders = workspace?.orders.filter(order => dayEventIds.has(order.event_id)) ?? [];
  const { portions, total } = summarizeOrders(dayOrders);
  const stats = [
    { label: "訂單筆數", value: dayOrders.length, icon: "單", tone: "info" },
    { label: "餐點份數", value: portions, icon: "份", tone: "success" },
    { label: "預訂金額", value: formatAmount(total), icon: "$", tone: "primary" },
  ];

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
    {dayEvents.length > 0 && <div className="vendor-orders-content">
      <h2>當日備餐總覽 <time dateTime={date}>{date}</time></h2>
      <section className="vendor-stat-grid vendor-order-summary" aria-label="當日預訂摘要">
        {stats.map(stat => (
          <div className="vendor-stat-card" key={stat.label}>
            <span className="vendor-stat-top">
              <span>{stat.label}</span>
              <b className={`vendor-stat-icon vendor-stat-icon-${stat.tone}`} aria-hidden="true">{stat.icon}</b>
            </span>
            <strong>{stat.value}</strong>
          </div>
        ))}
      </section>
      {dayEvents.map(item => (
        <OrderSession key={item.id} event={item} orders={dayOrders.filter(order => order.event_id === item.id)} />
      ))}
    </div>}
  </VendorShell>;
}
