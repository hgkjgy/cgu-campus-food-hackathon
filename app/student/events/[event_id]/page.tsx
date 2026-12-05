import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { listMenuItems } from "../../../../backend/features/menu/service";
import { getOrderingEvent } from "../../../../backend/features/orders/ordering-events";
import { listVendorReviews } from "../../../../backend/features/reviews/service";
import { getOrderDevelopmentUser, isOrderDevelopmentAuthEnabled } from "../../../../backend/shared/auth";
import { getDb } from "../../../../backend/shared/db";
import { StudentCheckout } from "../../../../frontend/src/features/student/StudentCheckout";
import { StudentShell } from "../../../../frontend/src/features/student/StudentShell";
import { trucks } from "../../../../frontend/src/features/student/truck-profiles";

export default async function StudentEventOrderRoute({ params }: { params: Promise<{ event_id: string }> }) {
  const { event_id } = await params;
  if (isOrderDevelopmentAuthEnabled()) {
    const user = getOrderDevelopmentUser(await cookies());
    if (user?.role !== "student") {
      redirect("/student/login?" + new URLSearchParams({ returnTo: `/student/events/${encodeURIComponent(event_id)}` }));
    }
    const db = await getDb();
    const event = await getOrderingEvent(db, event_id);
    if (!event) notFound();
    const [menu, reviews] = await Promise.all([
      listMenuItems(db, user, event_id).catch(() => null),
      listVendorReviews(db, event.vendor_id).catch(() => null),
    ]);
    return <StudentShell activePage="calendar" campusPreview>
      <div className="student-order-flow">
      <section className="calendar-card">
        <Link href={`/student/calendar?date=${event.service_date}`}>返回行事曆</Link>
        <h1>{event.vendor_name}</h1>
        <p>預定取餐 {event.service_date} · {event.start_time}–{event.end_time} · {event.location_name}</p>
      </section>
      {menu ? <StudentCheckout key={event_id} eventId={event_id} menu={menu} closed={Date.now() >= Date.parse(event.closes_at)} />
        : <p role="alert">菜單載入失敗，請重新整理。</p>}
      <section className="calendar-card" aria-label="餐車評論">
        <h2>餐車評論</h2>
        {reviews?.rating_average != null ? <>
          <p>{reviews.rating_average.toFixed(1)} 星 · {reviews.review_count} 則評論</p>
          <ul>{reviews.items.map(review => <li key={review.id}><strong>{review.rating} 星</strong> {review.comment}</li>)}</ul>
        </> : <p>{reviews ? "尚無評論" : "評論載入失敗，請重新整理。"}</p>}
      </section>
      </div>
    </StudentShell>;
  }
  const truck = trucks.find(item => item.eventId === event_id);
  if (!truck) notFound();
  redirect(`/student/trucks/${truck.slug}#menu`);
}
