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
import "../../../frontend/src/features/vendor/vendor-orders.css";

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
          <div className="vendor-prep-card">
            <h4>備餐清單</h4>
            <VendorPrepList orders={orders} />
          </div>
        </div>
      )}
    </section>
  );
}

const weekdayFormat = new Intl.DateTimeFormat("zh-TW", { timeZone: "UTC", weekday: "short" });
const formatServiceDate = (value: string) => `${value.replaceAll("-", "/")}（${weekdayFormat.format(new Date(`${value}T00:00:00Z`)).replace("週", "")}）`;
const hhmm = (value: string) => value.slice(0, 5);

export default async function VendorOrdersPage({ searchParams }: {
  searchParams: Promise<{ date?: string | string[]; event_id?: string | string[] }>;
}) {
  const user = await requirePageRole("vendor", "/login");
  const query = await searchParams;
  const date = orderServiceDate(query.date);
  const db = await getDb();
  const { rows: [vendor] } = await db.query<{ id: string }>("SELECT id FROM vendors WHERE user_id = $1", [user.id]);
  const events = (await listEvents(date)).filter(event => event.vendor_id === vendor?.id);
  // 場次分頁顯示場地名稱與時段，沿用 getOrderingEvent 取得的 location_name、start_time、end_time。
  const sessions = (await Promise.all(events.map(item => getOrderingEvent(db, item.id)))).filter(item => item !== undefined);
  const selected = sessions.find(item => item.event_id === query.event_id) ?? sessions[0];
  const event = selected;

  // 當日各場次的訂單明細與備餐清單（資料庫資料，只含登入廠商自己的場次）
  const workspace = await getVendorDemoData({ cookies: await cookies() });
  const dayEvents = (workspace?.events.filter(item => item.service_date === date) ?? []).sort((first, second) =>
    first.start_time.localeCompare(second.start_time) || first.location_name.localeCompare(second.location_name, "zh-TW"));
  const dayEventIds = new Set(dayEvents.map(item => item.id));
  const dayOrders = workspace?.orders.filter(order => dayEventIds.has(order.event_id)) ?? [];
  const studentNames = Object.fromEntries(dayOrders.map(order => [order.id, order.student_name]));
  const { portions, total } = summarizeOrders(dayOrders);
  const stats = [
    { label: "訂單筆數", value: dayOrders.length, icon: "單", tone: "info" },
    { label: "餐點份數", value: portions, icon: "份", tone: "success" },
    { label: "預訂金額", value: formatAmount(total), icon: "$", tone: "primary" },
  ];

  return <VendorShell activePage="orders">
    <div className="page-intro">
      <div>
        <h1>訂單與取餐</h1>
        <p className="page-lead">選擇場次查看學生預訂與備餐數量，學生到場取餐後按「確認取餐」。</p>
      </div>
    </div>
    <div className="vendor-orders-page">
      <section className="vendor-dashboard-card vendor-orders-toolbar" aria-label="選擇場次">
        <form className="vendor-orders-date-form" action="/vendor/orders" method="get">
          <label htmlFor="vendor-orders-date">場次日期</label>
          <div>
            <input id="vendor-orders-date" className="vendor-orders-date-input" type="date" name="date" defaultValue={date} required />
            <button className="btn btn-primary" type="submit">查詢場次</button>
          </div>
        </form>
        {sessions.length > 0 ? (
          <nav className="vendor-session-tabs" aria-label="自家場次">
            {sessions.map(item => (
              <Link className={item.event_id === selected?.event_id ? "vendor-session-tab is-active" : "vendor-session-tab"}
                key={item.event_id} href={{ pathname: "/vendor/orders", query: { date, event_id: item.event_id } }}
                aria-current={item.event_id === selected?.event_id ? "page" : undefined}>
                <strong>{item.location_name}</strong>
                <small>{slotLabels[item.slot]}・{hhmm(item.start_time)}–{hhmm(item.end_time)}</small>
              </Link>
            ))}
          </nav>
        ) : (
          <div className="vendor-empty-state">
            <b aria-hidden="true">空</b>
            <strong>{formatServiceDate(date)} 沒有自家已核准場次</strong>
            <small>換一個日期查詢，或到進駐行事曆送出進駐申請。</small>
            <Link className="btn btn-outline btn-sm" href="/vendor/applications">前往進駐行事曆</Link>
          </div>
        )}
      </section>
      {event && <section className="vendor-dashboard-card vendor-session-head" aria-label="目前場次">
        <div className="vendor-session-date">
          <strong>{event.service_date.slice(8)}</strong>
          <small>{Number(event.service_date.slice(5, 7))} 月</small>
        </div>
        <div className="vendor-session-meta">
          <h2>{event.location_name}・{slotLabels[event.slot]}</h2>
          <p>{formatServiceDate(event.service_date)}・取餐時間 {hhmm(event.start_time)}–{hhmm(event.end_time)}</p>
        </div>
        <span className="vendor-order-status is-collected">已核准場次</span>
      </section>}
      {event && <VendorLiveOrders key={event.event_id} eventId={event.event_id} studentNames={studentNames} />}
      {event && <VendorEventReport key={`report-${event.event_id}`} eventId={event.event_id} />}
      {dayEvents.length > 0 && <div className="vendor-orders-content">
        <div className="vendor-orders-section-head">
          <h2>當日備餐總覽</h2>
          <time className="vendor-count-pill" dateTime={date}>{formatServiceDate(date)}</time>
        </div>
        <section className="vendor-stat-grid vendor-order-summary vendor-order-summary-3" aria-label="當日預訂摘要">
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
    </div>
  </VendorShell>;
}
