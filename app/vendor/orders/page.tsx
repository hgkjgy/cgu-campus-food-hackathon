import Link from "next/link";
import { cookies } from "next/headers";
import { z } from "zod";
import { getVendorDemoData, type VendorDemoWorkspace } from "../../../backend/features/vendors/demo-workspace";
import { listEvents } from "../../../backend/features/events/service";
import { getOrderingEvent, orderServiceDate } from "../../../backend/features/orders/ordering-events";
import { getOrderDevelopmentUser, isOrderDevelopmentAuthEnabled } from "../../../backend/shared/auth";
import { getDb } from "../../../backend/shared/db";
import { VendorLiveOrders } from "../../../frontend/src/features/vendor/VendorLiveOrders";
import { VendorPrepList } from "../../../frontend/src/features/vendor/VendorPrepList";
import type { Slot } from "../../../contract";
import { VendorShell } from "../../../frontend/src/features/vendor/VendorShell";
import "../../../frontend/src/features/vendor/vendor-orders.css";

type Event = VendorDemoWorkspace["events"][number];
type Order = VendorDemoWorkspace["orders"][number];

const slotLabels: Record<Slot, string> = { lunch: "午餐", dinner: "晚餐" };
const serviceDateSchema = z.iso.date();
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

async function VendorOrdersPreview({
  searchParams,
}: { searchParams: Promise<{ date?: string | string[] }> }) {
  const workspace = await getVendorDemoData({ cookies: await cookies() });
  const { date } = await searchParams;
  const requestedDate = serviceDateSchema.safeParse(date);
  const dates = [...new Set(workspace?.events.map(event => event.service_date))].sort();
  const defaultDate = dates.find(value => value >= (workspace?.reference_date ?? "")) ?? dates.at(-1);
  const selectedDate = requestedDate.success ? requestedDate.data : defaultDate;
  const events = workspace?.events.filter(event => event.service_date === selectedDate) ?? [];
  events.sort((first, second) =>
    first.start_time.localeCompare(second.start_time) || first.location_name.localeCompare(second.location_name, "zh-TW"));
  const eventIds = new Set(events.map(event => event.id));
  const orders = workspace?.orders.filter(order => eventIds.has(order.event_id)) ?? [];
  const { portions, total } = summarizeOrders(orders);
  const stats = [
    { label: "訂單筆數", value: orders.length, icon: "單", tone: "info" },
    { label: "餐點份數", value: portions, icon: "份", tone: "success" },
    { label: "預訂金額", value: formatAmount(total), icon: "$", tone: "primary" },
  ];

  return (
    <VendorShell activePage="orders">
      <div className="page-intro">
        <div>
          <h1>訂單管理</h1>
          <p className="page-lead">按進駐日期查看各場次的預訂與備餐份數。</p>
        </div>
        <span className="status-pill"><span className="status-dot" />展示資料</span>
      </div>
      {!workspace ? (
        <section className="vendor-dashboard-card">
          <p>請登入餐車帳號查看訂單。</p>
          <Link className="btn btn-primary" href="/login">前往登入</Link>
        </section>
      ) : (
        <div className="vendor-orders-content">
          {dates.length > 0 && (
            <nav className="vendor-order-dates" aria-label="進駐日期">
              {dates.map(value => (
                <Link
                  key={value}
                  href={`/vendor/orders?date=${value}`}
                  className={value === selectedDate ? "btn btn-primary" : "btn btn-outline"}
                  aria-current={value === selectedDate ? "date" : undefined}
                >
                  <time dateTime={value}>{value}</time>
                </Link>
              ))}
            </nav>
          )}
          {selectedDate && <h2>進駐日期 <time dateTime={selectedDate}>{selectedDate}</time></h2>}
          {events.length === 0 ? (
            <section className="vendor-dashboard-card">
              <p className="vendor-orders-empty">{dates.length ? "這天沒有自家進駐場次。" : "目前還沒有核准的進駐場次。"}</p>
            </section>
          ) : (
            <>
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
              {events.map(event => (
                <OrderSession key={event.id} event={event} orders={orders.filter(order => order.event_id === event.id)} />
              ))}
            </>
          )}
        </div>
      )}
    </VendorShell>
  );
}

export default async function VendorOrdersPage({ searchParams }: {
  searchParams: Promise<{ date?: string | string[]; event_id?: string | string[] }>;
}) {
  if (!isOrderDevelopmentAuthEnabled()) return <VendorOrdersPreview searchParams={searchParams} />;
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
    {event && <VendorLiveOrders key={event.event_id} eventId={event.event_id} />}
  </VendorShell>;
}
