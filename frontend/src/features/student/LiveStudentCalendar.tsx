import Link from "next/link";
import { StudentShell } from "./StudentShell";
import type { ServiceEvent } from "../../../../contract";
import "./student-order-flow.css";

type EventRow = ServiceEvent & { vendor_name: string };

export function LiveStudentCalendar({ date, events, signedIn, failed }: {
  date: string;
  events: EventRow[];
  signedIn: boolean;
  failed: boolean;
}) {
  return <StudentShell activePage="calendar" campusPreview>
    <div className="student-order-flow">
    <section className="calendar-card">
      <div className="calendar-toolbar"><h1>餐車行事曆</h1></div>
      <form action="/student/calendar" method="get">
        <label>選取場次日期 <input type="date" name="date" defaultValue={date} required /></label>{" "}
        <button className="btn btn-primary" type="submit">查詢場次</button>
      </form>
    </section>
    <section className="calendar-card" aria-label="該日進駐場次">
      <h2>進駐場次</h2>
      {!signedIn && <Link className="btn btn-primary" href={{ pathname: "/student/login", query: { returnTo: `/student/calendar?date=${date}` } }}>學生登入</Link>}
      {failed && <p role="alert">場次載入失敗，請重新查詢。</p>}
      {signedIn && !failed && (events.length === 0 ? <p>這天沒有已核准的餐車場次。</p> : <ul className="flow-list">
        {events.map(event => <li key={event.id}><div className="dish-copy">
          <h3>{event.vendor_name}</h3><p>{event.slot === "lunch" ? "午餐" : "晚餐"}</p>
        </div><Link className="btn btn-outline" href={`/student/events/${encodeURIComponent(event.id)}`}>查看菜單</Link></li>)}
      </ul>)}
    </section>
    </div>
  </StudentShell>;
}
