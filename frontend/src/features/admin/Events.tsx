"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { resolveVendorName, resolveLocationName, resolveVenueTone, type CampusDirectory } from "./campus-directory";
import { demoVenues, periodLabel, readDirectory, readMonthEvents, scheduleToday, type ScheduleItem } from "./schedule-data";

const weekdays = ["一", "二", "三", "四", "五", "六", "日"];
function dateAt(day: string) { return new Date(day + "T12:00:00Z"); }
function shiftDay(day: string, amount: number) {
  const date = dateAt(day);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}
function monthDays(month: string) {
  const date = dateAt(month + "-01");
  date.setUTCMonth(date.getUTCMonth() + 1, 0);
  return date.getUTCDate();
}
function shiftMonth(day: string, amount: number) {
  const date = dateAt(day.slice(0, 7) + "-01");
  date.setUTCMonth(date.getUTCMonth() + amount);
  const month = date.toISOString().slice(0, 7);
  return month + "-" + String(Math.min(Number(day.slice(-2)), monthDays(month))).padStart(2, "0");
}
type MonthResult = { key: string; data: { directory: CampusDirectory; items: ScheduleItem[] } } | { key: string; error: string };

export default function Events({ demo }: { demo: boolean }) {
  const today = scheduleToday(demo);
  const [day, setDay] = useState(today);
  const [location, setLocation] = useState("");
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<MonthResult | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const month = day.slice(0, 7), key = [demo, month, revision].join(":");
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([readDirectory(demo, controller.signal), readMonthEvents(month, demo, controller.signal)])
      .then(([directory, items]) => { if (!controller.signal.aborted) setState({ key, data: { directory, items } }); })
      .catch(error => { if (!controller.signal.aborted) setState({ key, error: error instanceof Error ? error.message : "無法載入場次。" }); });
    return () => controller.abort();
  }, [key, month, demo]);
  const result = state?.key === key ? state : null;
  const data = result && "data" in result ? result.data : null;
  const sites = new Map<string, { id: string; name: string; tone: string }>();
  if (data) {
    for (const row of data.directory.locations) sites.set(row.id, { ...row, tone: resolveVenueTone(data.directory, { location_id: row.id }) });
    for (const row of data.items) if (!sites.has(row.location_id)) sites.set(row.location_id, { id: row.location_id, name: resolveLocationName(data.directory, row), tone: resolveVenueTone(data.directory, row) });
  }
  const activeLocation = sites.has(location) ? location : "";
  const byDay = new Map<string, ScheduleItem[]>();
  for (const item of data?.items ?? []) {
    if (activeLocation && item.location_id !== activeLocation) continue;
    const group = byDay.get(item.service_date) ?? [];
    group.push(item); byDay.set(item.service_date, group);
  }
  const offset = (dateAt(month + "-01").getUTCDay() + 6) % 7;
  const days = monthDays(month);
  const selectedEvents = byDay.get(day) ?? [];
  function navigate(e: KeyboardEvent<HTMLButtonElement>, date: string) {
    const offsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    const delta = offsets[e.key];
    if (delta === undefined) return;
    e.preventDefault();
    const next = shiftDay(date, delta);
    setDay(next);
    requestAnimationFrame(() => grid.current?.querySelector<HTMLButtonElement>('[data-date="' + next + '"]')?.focus());
  }
  return <>
    <section className="panel calendar" aria-label="出攤月曆">
      <div className="month-toolbar"><h2>{Number(month.slice(0, 4))} 年 {Number(month.slice(-2))} 月</h2><div className="month-actions">
        <button className="button small" aria-label="上一個月" onClick={() => setDay(shiftMonth(day, -1))}>上月</button>
        <button className="button small" onClick={() => setDay(today)}>本月</button>
        <button className="button small" aria-label="下一個月" onClick={() => setDay(shiftMonth(day, 1))}>下月</button>
        <label className="field"><input aria-label="跳至日期" type="date" value={day} onChange={e => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value) && e.target.validity.valid) setDay(e.target.value); }} /></label>
      </div></div>
      <div className="weekdays" aria-hidden="true">{weekdays.map(d => <span key={d}>{d}</span>)}</div>
      <div className="month-grid" ref={grid} role="group" aria-label="月曆日期">
        {Array.from({ length: Math.ceil((offset + days) / 7) * 7 }, (_, i) => {
          const number = i - offset + 1;
          if (number < 1 || number > days) return <span className="month-pad" key={i} />;
          const date = month + "-" + String(number).padStart(2, "0");
          const events = byDay.get(date) ?? [];
          const names = events.map(row => resolveLocationName(data!.directory, row) + " · " + resolveVendorName(data!.directory, row));
          return <button className="month-day" key={i} data-date={date} type="button" tabIndex={date === day ? 0 : -1}
            aria-label={date + (data ? "，" + events.length + " 場 " + names.join("、") : "")} aria-pressed={date === day} aria-current={today === date ? "date" : undefined}
            title={names.join("、")} onKeyDown={e => navigate(e, date)} onClick={() => setDay(date)}>
            <span className="day-num">{number}</span>
            {data && events.length > 0 && <><span className="day-marks" aria-hidden="true">{events.map(row => <i key={row.id} className={resolveVenueTone(data.directory, row)} />)}</span>
              <small className="day-caption">{events.length === 1 ? resolveVendorName(data.directory, events[0]!) : events.length + " 場餐車"}</small></>}
          </button>;
        })}
      </div>
      <div className="legend-head"><h3>場地圖例</h3><button className="filter-all" aria-pressed={!activeLocation} onClick={() => setLocation("")}>全部場地</button></div>
      <div className="venue-legend" role="group" aria-label="依場地篩選">{[...sites.values()].map(site =>
        <button key={site.id} className={"venue-filter " + site.tone} aria-pressed={activeLocation === site.id} onClick={() => setLocation(activeLocation === site.id ? "" : site.id)}>
          <strong>{site.name}</strong>{demo && demoVenues.find(v => v.id === site.id)?.slots.map(slot => <small key={slot}>{periodLabel(slot, true)}</small>)}
        </button>)}</div>
    </section>
    <section className="panel"><div className="panel-head"><div><p className="meta">{day}</p><h2><span className="marked">當日出攤餐車</span></h2></div>
      {data && <span className="meta" aria-live="polite">{selectedEvents.length} 場</span>}</div>
      {!result && <p role="status">正在讀取本月場次…</p>}
      {result && "error" in result && <div className="notice" role="alert"><p>{result.error}</p><button className="button" onClick={() => setRevision(n => n + 1)}>重新讀取</button> <Link className="button" href="/login">校方登入</Link></div>}
      {data && (selectedEvents.length === 0 ? <p className="empty">這一天沒有符合條件的場次。</p> :
        <div className="schedule">{selectedEvents.map(row => <div className={"venue-event " + resolveVenueTone(data.directory, row)} key={row.id}>
          <span className={"site-tag " + resolveVenueTone(data.directory, row)}>{resolveLocationName(data.directory, row)}</span>
          <div><strong>{resolveVendorName(data.directory, row)}</strong><small>{periodLabel(row.slot, demo)}</small></div>
        </div>)}</div>)}
    </section>
  </>;
}
