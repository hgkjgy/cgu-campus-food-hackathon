"use client";

import { useEffect, useState } from "react";
import styles from "./student-calendar.module.css";
import { StudentShell } from "./StudentShell";
import { fetchStudentEvents, type StudentServiceEvent } from "./student-campus-api";

const parseDate = (value: string) => new Date(value + "T00:00:00Z");
const dateKey = (date: Date) => date.toISOString().slice(0, 10);
const addDays = (date: Date, days: number) => new Date(date.getTime() + days * 86_400_000);
const weekdays = ["日", "一", "二", "三", "四", "五", "六"];
const fullDate = new Intl.DateTimeFormat("zh-TW", { dateStyle: "full", timeZone: "UTC" });
const weekRange = new Intl.DateTimeFormat("zh-TW", { dateStyle: "medium", timeZone: "UTC" });

export function StudentCalendarApi({ today }: { today: string }) {
  const [selected, setSelected] = useState(today);
  const selectedDate = parseDate(selected);
  const sunday = addDays(selectedDate, -selectedDate.getUTCDay());
  const weekTitle = weekRange.formatRange(sunday, addDays(sunday, 6));
  const monthTitle = new Intl.DateTimeFormat("zh-TW", {
    year: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(selectedDate);
  const selectedTitle = new Intl.DateTimeFormat("zh-TW", {
    month: "long",
    day: "numeric",
    weekday: "long",
    timeZone: "UTC",
  }).format(selectedDate);

  const moveWeek = (weeks: number) => {
    setSelected((previous) => dateKey(addDays(parseDate(previous), weeks * 7)));
  };

  return (
    <StudentShell activePage="calendar" campusPreview usesSharedSession>
      <header className="lunch-poster">
        <div className="lunch-poster-copy">
          <time dateTime={selected.slice(0, 7)}>{monthTitle}</time>
          <h1>餐車行事曆</h1>
          <p>查看每天進駐校園的餐車。</p>
        </div>
      </header>

      <section className="calendar-card">
        <div className="calendar-toolbar">
          <h2>{weekTitle}</h2>
          <div className={`calendar-controls ${styles.weekArrows}`}>
            <button className="round-button" type="button" onClick={() => moveWeek(-1)} aria-label="上一週">
              ‹
            </button>
            <button className="round-button" type="button" onClick={() => moveWeek(1)} aria-label="下一週">
              ›
            </button>
          </div>
        </div>

        <div className={styles.weekGrid} role="group" aria-label="一週日期">
          {weekdays.map((weekday, index) => {
            const day = addDays(sunday, index);
            const value = dateKey(day);
            const isSelected = value === selected;
            return (
              <button
                key={value}
                type="button"
                className={`date-option${isSelected ? " is-selected" : ""}`}
                onClick={() => setSelected(value)}
                aria-label={fullDate.format(day)}
                aria-pressed={isSelected}
                aria-current={value === today ? "date" : undefined}
              >
                <small>{weekday}</small>
                <strong>{day.getUTCDate()}</strong>
              </button>
            );
          })}
        </div>
      </section>
      <section aria-live="polite">
        <h2 className="content-heading">{selectedTitle}的餐車</h2>
        <StudentEventResults key={selected} date={selected} />
      </section>
    </StudentShell>
  );
}

type EventResults = { status: "loading" } | { status: "ready"; events: StudentServiceEvent[] }
  | { status: "error"; message: string };

const slotLabels: Record<StudentServiceEvent["slot"], string> = { lunch: "午餐", dinner: "晚餐" };

function StudentEventResults({ date }: { date: string }) {
  const [result, setResult] = useState<EventResults>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void fetchStudentEvents(date, controller.signal).then(events => {
      if (!controller.signal.aborted) setResult({ status: "ready", events });
    }, (error: unknown) => {
      if (!controller.signal.aborted) {
        setResult({ status: "error", message: error instanceof Error ? error.message : "載入場次失敗。" });
      }
    });
    return () => controller.abort();
  }, [date, attempt]);

  if (result.status === "loading") return <p role="status">正在載入場次…</p>;
  if (result.status === "error") return <div>
    <p role="alert">{result.message}</p>
    <button className="btn btn-outline" type="button" onClick={() => {
      setResult({ status: "loading" });
      setAttempt(previous => previous + 1);
    }}>重新載入</button>
  </div>;
  if (!result.events.length) return <p>這天沒有安排餐車。</p>;

  const events = [...result.events].sort((a, b) => a.location_id.localeCompare(b.location_id)
    || Number(a.slot === "dinner") - Number(b.slot === "dinner") || a.id.localeCompare(b.id));

  return <ul className={styles.results}>
    {events.map(event => <li key={event.id}>
      <article className="event-card" data-event-id={event.id} data-vendor-id={event.vendor_id}>
        <div className="event-card-body">
          <span className="time-pill">{slotLabels[event.slot]}</span>
          <h3>{event.vendor_name ?? `餐車 ${event.vendor_id}`}</h3>
          <p className="event-location">場地 {event.location_id}</p>
        </div>
      </article>
    </li>)}
  </ul>;
}
