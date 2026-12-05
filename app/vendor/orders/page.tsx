import Link from "next/link";
import { listEvents } from "../../../backend/features/events/service";
import { getOrderingEvent, orderServiceDate } from "../../../backend/features/orders/ordering-events";
import { getDb } from "../../../backend/shared/db";
import { requirePageRole } from "../../../backend/shared/page-auth";
import { VendorEventReport } from "../../../frontend/src/features/vendor/VendorEventReport";
import { VendorLiveOrders } from "../../../frontend/src/features/vendor/VendorLiveOrders";
import { VendorShell } from "../../../frontend/src/features/vendor/VendorShell";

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
