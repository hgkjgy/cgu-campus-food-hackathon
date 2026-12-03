import { StudentShell } from "./StudentShell";

import { TruckCard } from "./TruckCard";
import { trucks } from "./truck-profiles";

export function CalendarPage() {
  return (
    <StudentShell activePage="calendar" campusPreview>
      <header className="lunch-poster">
        <div className="lunch-poster-copy">
          <time dateTime="2026-12">2026 年 12 月</time>
          <h1>餐車行事曆</h1>
          <p>選一個日期，看看今天有哪些餐車在校園裡。</p>
        </div>
      </header>
      <section className="calendar-card">
        <div className="calendar-toolbar"><div><p className="section-overline">本週日期</p><h2>2026 年 12 月</h2></div><div className="calendar-controls"><button type="button" className="round-button" aria-label="上個月">‹</button><button type="button" className="round-button" aria-label="下個月">›</button></div></div>
        <div className="date-strip" aria-label="日期選擇"><div className="date-option"><small>五</small><strong>4</strong></div><div className="date-option is-selected"><small>六</small><strong>5</strong><span>今天</span></div><div className="date-option"><small>日</small><strong>6</strong></div><div className="date-option"><small>一</small><strong>7</strong></div><div className="date-option"><small>二</small><strong>8</strong></div><div className="date-option date-option-muted"><small>三</small><strong>9</strong></div></div>
      </section>
      <div className="content-heading"><div><p className="section-overline">2026 / 12 / 05・星期六</p><h2>今日進駐</h2></div><div className="calendar-status"><span>{trucks.filter(truck => truck.eventId).length} 個場次 · {trucks.filter(truck => !truck.eventId).length} 台展示餐車</span><small>晚餐 17:00–20:00 尚無餐車</small></div></div>
      <section className="event-list">
        {trucks.map(truck => <TruckCard key={truck.slug} truck={truck} />)}
      </section>
    </StudentShell>
  );
}
