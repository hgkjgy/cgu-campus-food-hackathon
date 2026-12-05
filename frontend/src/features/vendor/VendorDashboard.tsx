import Link from "next/link";
import type { Application, MenuItem, Order, OrderItem, ServiceEvent, Slot, SlotDefinition } from "../../../../contract";
import { VendorGreeting, VendorShell } from "./VendorShell";

type Session = Pick<ServiceEvent, "id" | "location_id" | "service_date" | "slot"> & { location_name: string };
type DashboardEvent = Session & Pick<SlotDefinition, "start_time" | "end_time">;
type DashboardApplication = Session & Pick<Application, "status">;
type DashboardOrder = Pick<Order, "id" | "event_id" | "status" | "total_amount"> & {
  items: readonly Pick<OrderItem, "item_name" | "quantity">[];
};

type DashboardData = {
  reference_date: string;
  events: readonly DashboardEvent[];
  applications: readonly DashboardApplication[];
  invitations: readonly { id: string }[];
  menu_items: readonly Pick<MenuItem, "id">[];
  orders: readonly DashboardOrder[];
};

const weekdays = ["一", "二", "三", "四", "五", "六", "日"];
const slotLabels: Record<Slot, string> = { lunch: "午餐", dinner: "晚餐" };
const amountFormat = new Intl.NumberFormat("zh-TW", {
  style: "currency", currency: "TWD", maximumFractionDigits: 0,
});

function calendarHref(date: string) {
  return `/vendor/applications?date=${date}`;
}

function orderHref(date: string) {
  return `/vendor/orders?date=${date}`;
}

function shortDate(date: string) {
  return date.slice(5).replace("-", "/");
}

function sessionLabel(session: Session) {
  return `${session.location_name}・${slotLabels[session.slot]}`;
}

function DashboardWeek({ referenceDate, events, pendingApplications }: {
  referenceDate: string;
  events: readonly DashboardEvent[];
  pendingApplications: readonly DashboardApplication[];
}) {
  const monday = new Date(`${referenceDate}T00:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  const days = weekdays.map((weekday, offset) => {
    const date = new Date(monday);
    date.setUTCDate(date.getUTCDate() + offset);
    return { weekday, date: date.toISOString().slice(0, 10) };
  });
  const range = [days[0]?.date, days.at(-1)?.date].map(date => date?.replaceAll("-", "/")).join("–");

  return (
    <section className="vendor-dashboard-card">
      <div className="vendor-dashboard-card-head">
        <div><h2>本週進駐行事曆</h2><p>{range}</p></div>
        <Link className="btn btn-outline btn-sm" href={calendarHref(referenceDate)}>完整行事曆 <span aria-hidden="true">→</span></Link>
      </div>
      <div className="vendor-status-legend">
        <span><i className="legend-dot legend-dot-approved" />已核准</span>
        <span><i className="legend-dot legend-dot-pending" />待審核</span>
      </div>
      <div className="vendor-week-grid">
        {days.map(({ weekday, date }) => {
          const approved = events.filter(event => event.service_date === date);
          const pending = pendingApplications.filter(application => application.service_date === date);
          const entries = [
            ...approved.map(session => ({ session, state: "approved", label: "已核准" })),
            ...pending.map(session => ({ session, state: "pending", label: "待審核" })),
          ];
          return (
            <div className={`vendor-week-day is-${entries[0]?.state ?? "empty"}`} key={date}>
              <div className="vendor-week-day-head">
                <small>星期{weekday}</small><strong><time dateTime={date}>{shortDate(date)}</time></strong>
              </div>
              {entries.map(({ session, state, label }) => (
                <div className={`is-${state}`} key={session.id}>
                  <Link className="vendor-week-slot" href={calendarHref(date)}>
                    <b>{label}</b><span>{session.location_name}</span><small>{slotLabels[session.slot]}</small>
                  </Link>
                </div>
              ))}
              {entries.length === 0 && <div className="vendor-week-empty">尚無進駐</div>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function VendorDashboard({ data }: { data: DashboardData | null }) {
  if (!data) {
    return (
      <VendorShell activePage="dashboard">
        <section className="vendor-dashboard-card">
          <h1>廠商總覽</h1>
          <p className="page-lead">請登入餐車帳號查看自家場次與訂單。</p>
          <Link className="btn btn-primary" href="/login">前往登入</Link>
        </section>
      </VendorShell>
    );
  }

  const events = [...data.events].sort((first, second) =>
    first.service_date.localeCompare(second.service_date) || first.start_time.localeCompare(second.start_time));
  const nextEvent = events.find(event => event.service_date >= data.reference_date);
  const pending = data.applications.filter(application => application.status === "pending");
  const reservedCount = data.orders.filter(order => order.status === "reserved").length;
  const recentOrders = data.orders.slice(0, 3);
  const invitationsHref = "/vendor/applications#vendor-invitations";
  const pendingHref = "/vendor/applications#vendor-applications";
  const stats = [
    { label: "下次進駐日期", icon: "日", tone: "primary", value: nextEvent ? shortDate(nextEvent.service_date) : "—",
      detail: nextEvent ? sessionLabel(nextEvent) : "尚未安排", href: calendarHref(nextEvent?.service_date ?? data.reference_date) },
    { label: "待審核申請", icon: "時", tone: "warning", value: pending.length,
      detail: "筆等待校方回覆", href: pendingHref },
    { label: "正式商品", icon: "菜", tone: "success", value: data.menu_items.length,
      detail: "款餐點已上架", href: "/vendor/products" },
    { label: "待處理訂單", icon: "單", tone: "info", value: reservedCount,
      detail: "已預訂・待取餐", href: "/vendor/orders" },
  ];
  const todos = [
    { count: pending.length, icon: "時", tone: "warning", title: `${pending.length} 筆申請等待校方審核`, href: pendingHref },
    { count: data.invitations.length, icon: "邀", tone: "success", title: `${data.invitations.length} 則校方邀請`, href: invitationsHref },
    { count: reservedCount, icon: "單", tone: "info", title: `${reservedCount} 筆學生預訂待備餐`, href: "/vendor/orders" },
  ].filter(todo => todo.count > 0);
  const eventById = new Map(events.map(event => [event.id, event]));

  return (
    <VendorShell activePage="dashboard">
      <div className="vendor-dashboard">
        <section className="vendor-welcome-card">
          <div>
            <p className="eyebrow"><time dateTime={data.reference_date}>{data.reference_date.replaceAll("-", "/")}</time>・展示資料</p>
            <VendorGreeting />
            <p className="vendor-welcome-sub">
              <span aria-hidden="true">餐</span>
              {nextEvent
                ? `下一場進駐是 ${shortDate(nextEvent.service_date)}・${sessionLabel(nextEvent)} ${nextEvent.start_time}–${nextEvent.end_time}`
                : "目前尚未安排進駐場次"}
            </p>
          </div>
          <div className="vendor-welcome-actions">
            <Link className="btn btn-primary" href={calendarHref(data.reference_date)}>查看進駐行事曆</Link>
            {nextEvent && (
              <Link className="btn btn-outline" href={orderHref(nextEvent.service_date)}>查看當日訂單 <span aria-hidden="true">→</span></Link>
            )}
          </div>
        </section>

        <section className="vendor-stat-grid" aria-label="營運摘要">
          {stats.map(stat => (
            <Link className="vendor-stat-card" href={stat.href} key={stat.label}>
              <span className="vendor-stat-top">
                <span>{stat.label}</span><b className={`vendor-stat-icon vendor-stat-icon-${stat.tone}`} aria-hidden="true">{stat.icon}</b>
              </span>
              <strong>{stat.value}</strong><small>{stat.detail} <span aria-hidden="true">→</span></small>
            </Link>
          ))}
        </section>

        <DashboardWeek referenceDate={data.reference_date} events={events} pendingApplications={pending} />

        <div className="vendor-dashboard-columns">
          <section className="vendor-dashboard-card">
            <div className="vendor-dashboard-card-head"><h2>待辦事項</h2></div>
            <div className="vendor-todo-list">
              {todos.length === 0 && <p className="page-lead">目前沒有待辦事項。</p>}
              {todos.map(todo => (
                <Link className="vendor-todo-item" href={todo.href} key={todo.href}>
                  <b className={`vendor-todo-icon is-${todo.tone}`} aria-hidden="true">{todo.icon}</b>
                  <span><strong>{todo.title}</strong></span>
                  <span className="vendor-todo-arrow" aria-hidden="true">›</span>
                </Link>
              ))}
            </div>
          </section>

          <section className="vendor-dashboard-card">
            <div className="vendor-dashboard-card-head">
              <h2>最新訂單</h2>
              <Link className="btn btn-outline btn-sm" href="/vendor/orders">全部訂單 <span aria-hidden="true">→</span></Link>
            </div>
            <div className="vendor-order-list">
              {recentOrders.length === 0 && <p className="page-lead">目前沒有學生預訂。</p>}
              {recentOrders.map(order => {
                const event = eventById.get(order.event_id);
                const collected = order.status === "collected";
                return (
                  <Link className="vendor-order-item" href={event ? orderHref(event.service_date) : "/vendor/orders"} key={order.id}>
                    <span>
                      <strong>#{order.id}</strong>
                      <small>{order.items.map(item => `${item.item_name} × ${item.quantity}`).join("、")}</small>
                      <small>
                        {event && `取餐 ${shortDate(event.service_date)}・${sessionLabel(event)}・`}
                        預訂金額 {amountFormat.format(order.total_amount)}
                      </small>
                    </span>
                    <b className={`vendor-order-status${collected ? " is-collected" : ""}`}>{collected ? "已取餐" : "待取餐"}</b>
                  </Link>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </VendorShell>
  );
}
