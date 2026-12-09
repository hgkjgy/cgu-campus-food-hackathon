import Link from "next/link";
import { StudentShell } from "./StudentShell";
import { TruckCard } from "./TruckCard";
import { trucks } from "./truck-profiles";
import type { ServiceEvent } from "../../../../contract";
import "./student-order-flow.css";
import styles from "./student-calendar.module.css";

type EventRow = ServiceEvent & { vendor_name: string };

const weekdays = ["日", "一", "二", "三", "四", "五", "六"];
const dateFormatter = new Intl.DateTimeFormat("zh-TW", { dateStyle: "full", timeZone: "UTC" });
const weekFormatter = new Intl.DateTimeFormat("zh-TW", { dateStyle: "medium", timeZone: "UTC" });
const slotNames = { lunch: "午餐", dinner: "晚餐" };

function shiftDate(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

const toUtcDate = (date: string) => new Date(`${date}T00:00:00Z`);
const weekdayOf = (date: string) => weekdays[toUtcDate(date).getUTCDay()];
const calendarHref = (date: string) => `/student/calendar?date=${date}`;

// 版面沿用學生端原本的行事曆設計；日期列與進駐場次改讀資料庫。
export function LiveStudentCalendar({ date, today, events, locations, slotTimes, failed }: {
  date: string;
  today: string;
  events: EventRow[];
  locations: Record<string, string>;
  slotTimes: Record<string, string>;
  failed: boolean;
}) {
  const [year, month, day] = date.split("-");
  const sunday = shiftDate(date, -toUtcDate(date).getUTCDay());
  const days = weekdays.map((_, offset) => shiftDate(sunday, offset));
  const weekTitle = weekFormatter.formatRange(toUtcDate(sunday), toUtcDate(shiftDate(sunday, 6)));
  const previewTrucks = trucks.filter(truck => !truck.eventId);

  return (
    <StudentShell activePage="calendar" campusPreview>
      <header className="lunch-poster">
        <div className="lunch-poster-copy">
          <time dateTime={`${year}-${month}`}>{year} 年 {Number(month)} 月</time>
          <h1>餐車行事曆</h1>
          <p>選一個日期，看看今天有哪些餐車在校園裡。</p>
        </div>
      </header>
      <section className="calendar-card">
        <div className="calendar-toolbar">
          <h2>{weekTitle}</h2>
          <div className="calendar-controls">
            <Link className="round-button" href={calendarHref(shiftDate(date, -7))} aria-label="上一週">‹</Link>
            <Link className="round-button" href={calendarHref(shiftDate(date, 7))} aria-label="下一週">›</Link>
          </div>
        </div>
        <nav className={styles.weekGrid} aria-label="一週日期">
          {days.map(value => (
            <Link key={value} href={calendarHref(value)} aria-current={value === date ? "date" : undefined}
              aria-label={dateFormatter.format(toUtcDate(value)) + (value === today ? "，今天" : "")}
              className={value === date ? "date-option is-selected" : "date-option"}>
              <small>{weekdayOf(value)}</small>
              <strong>{Number(value.slice(8))}</strong>
              {value === today && <span>今天</span>}
            </Link>
          ))}
        </nav>
      </section>
      <div className="content-heading">
        <div>
          <p className="section-overline">{year} / {month} / {day}・星期{weekdayOf(date)}</p>
          <h2>{date === today ? "今日進駐" : "當日進駐"}</h2>
        </div>
        <div className="calendar-status"><span>{failed ? "場次載入失敗" : `${events.length} 個場次`}</span></div>
      </div>
      <section className="event-list" aria-label="該日進駐場次">
        {failed && <p role="alert">場次載入失敗，請重新整理或換一個日期再試。</p>}
        {!failed && events.length === 0 && <p>這天沒有已核准的餐車場次，換個日期看看。</p>}
        {!failed && events.map(event => (
          <article className="event-card truck-card" key={event.id} aria-label={event.vendor_name}>
            <div className="calendar-truck-photo" role="img" aria-label="校園裡的餐車" />
            <div className="event-card-body">
              <div className="event-card-top">
                <span className="time-pill">{slotNames[event.slot]}{slotTimes[event.slot] ? ` ${slotTimes[event.slot]}` : ""}</span>
                <span className="available-pill"><span />可預訂</span>
              </div>
              <h3>{event.vendor_name}</h3>
              <p className="event-location">{locations[event.location_id] ?? event.location_id}</p>
              <div className="card-actions">
                <Link className="btn btn-primary" href={`/student/events/${encodeURIComponent(event.id)}`}>查看菜單 →</Link>
              </div>
            </div>
          </article>
        ))}
      </section>
      {previewTrucks.length > 0 && <>
        <div className="content-heading"><div><p className="section-overline">尚未安排進駐</p><h2>展示餐車</h2></div></div>
        <section className="event-list" aria-label="展示餐車">
          {previewTrucks.map(truck => <TruckCard key={truck.slug} truck={truck} />)}
        </section>
      </>}
    </StudentShell>
  );
}
