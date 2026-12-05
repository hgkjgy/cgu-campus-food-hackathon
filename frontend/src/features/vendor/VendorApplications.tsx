"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { slotSchema, type Application, type ApplicationStatus, type Slot, type SlotDefinition } from "../../../../contract";
import { submitApplication } from "../../services/applications";

type AvailableSlot = Pick<Application, "location_id" | "service_date" | "slot"> &
  Pick<SlotDefinition, "start_time" | "end_time"> & { location_name: string };
type CalendarDay = { service_date: string; available_slots: AvailableSlot[] };
type ApplicationRow = Omit<Application, "vendor_id"> & { location_name: string; event_id?: string };

const slotLabels: Record<Slot, string> = { lunch: "午餐", dinner: "晚餐" };
const statusLabels: Record<ApplicationStatus, string> = {
  pending: "待審核",
  approved: "已核准",
  rejected: "已退回",
};
const weekdays = new Intl.DateTimeFormat("zh-TW", { weekday: "short", timeZone: "Asia/Taipei" });
const shortDate = (date: string) => date.slice(5).replace("-", "/");

function sameSlot(application: ApplicationRow, slot: AvailableSlot) {
  return application.status === "pending" && application.service_date === slot.service_date &&
    application.slot === slot.slot && application.location_id === slot.location_id;
}

export function VendorApplications({
  initialDate, referenceDate, calendar, applications, children,
}: {
  initialDate: string;
  referenceDate: string;
  calendar: CalendarDay[];
  applications: ApplicationRow[];
  children?: ReactNode;
}) {
  const router = useRouter();
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlot | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const dayIndex = calendar.findIndex((day) => day.service_date === selectedDate);
  const weekStart = Math.floor(Math.max(dayIndex, 0) / 7) * 7;
  const week = calendar.slice(weekStart, weekStart + 7);
  const slots = calendar[dayIndex]?.available_slots ?? [];
  const confirmedToday = applications.filter((application) => (
    application.service_date === selectedDate && application.status === "approved"
  ));

  function selectDate(date: string) {
    setSelectedDate(date);
    setSubmitted(false);
  }

  function openSlot(slot: AvailableSlot) {
    setSelectedSlot(slot);
    setSubmitError("");
  }

  function closeDialog() {
    if (!submitting) setSelectedSlot(null);
  }

  // 送出後重新讀取伺服器資料，空位格與申請清單都以資料庫為準。
  async function submitSelectedApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedSlot || submitting) return;
    const { location_id, service_date, slot } = selectedSlot;
    setSubmitting(true);
    setSubmitError("");
    try {
      await submitApplication({ location_id, service_date, slot });
      setSelectedSlot(null);
      setSubmitted(true);
      router.refresh();
    } catch (error) {
      setSubmitError(error instanceof Error && error.message ? error.message : "目前無法送出申請，請稍後再試。");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="vendor-applications-content">
      <section className="vendor-dashboard-card" aria-labelledby="vendor-calendar-title">
        <div className="vendor-dashboard-card-head">
          <div>
            <h2 id="vendor-calendar-title">每週空位</h2>
            <p>{shortDate(week[0]?.service_date ?? selectedDate)}–{shortDate(week.at(-1)?.service_date ?? selectedDate)}</p>
          </div>
          <div className="vendor-week-controls">
            <button className="vendor-icon-button" type="button" aria-label="上一週" disabled={weekStart === 0}
              onClick={() => selectDate(calendar[weekStart - 7]?.service_date ?? selectedDate)}>‹</button>
            <button className="btn btn-outline btn-sm" type="button" onClick={() => selectDate(referenceDate)}>回到展示日期</button>
            <button className="vendor-icon-button" type="button" aria-label="下一週" disabled={weekStart + 7 >= calendar.length}
              onClick={() => selectDate(calendar[weekStart + 7]?.service_date ?? selectedDate)}>›</button>
          </div>
        </div>
        <div className="vendor-week-grid vendor-application-week">
          {week.map((day) => {
            const ownDay = applications.filter((application) => application.service_date === day.service_date);
            const confirmed = ownDay.filter((application) => application.status === "approved").length;
            const pending = ownDay.filter((application) => application.status === "pending").length;
            return (
              <button className="vendor-application-day" type="button" key={day.service_date}
                aria-pressed={day.service_date === selectedDate}
                onClick={() => selectDate(day.service_date)}>
                <span>{weekdays.format(new Date(`${day.service_date}T00:00:00+08:00`))}</span>
                <time dateTime={day.service_date}>{shortDate(day.service_date)}</time>
                {confirmed > 0 && <small className="vendor-app-status is-approved">自家進駐 {confirmed}</small>}
                {pending > 0 && <small className="vendor-app-status is-pending">待審 {pending}</small>}
                <small>{day.available_slots.length > 0 ? `${day.available_slots.length} 個空位` : "無可申請空位"}</small>
              </button>
            );
          })}
        </div>
        <h3 className="vendor-availability-title"><time dateTime={selectedDate}>{selectedDate}</time> 可申請空位</h3>
        {confirmedToday.length > 0 && (
          <p className="vendor-app-empty">
            自家進駐 {confirmedToday.map((application) =>
              `${application.location_name}・${slotLabels[application.slot]}`).join("、")}
          </p>
        )}
        {slots.length ? (
          <div className="vendor-availability">
            {slotSchema.options.map((slot) => {
              const options = slots.filter((option) => option.slot === slot);
              const times = options[0];
              return (
                <div className="vendor-availability-group" key={slot}>
                  <h4>{slotLabels[slot]} {times && <small>{times.start_time}–{times.end_time}</small>}</h4>
                  {options.length === 0 ? <p>無空位</p> : (
                    <ul>
                      {options.map((option) => {
                        const pending = applications.some((application) => sameSlot(application, option));
                        return (
                          <li key={option.location_id}>
                            <span>{option.location_name}</span>
                            {pending ? <small className="vendor-app-status is-pending">待審核</small> :
                              <button className="btn btn-outline btn-sm" type="button" onClick={() => openSlot(option)}
                                aria-label={`申請進駐 ${option.location_name} ${slotLabels[slot]}`}>申請進駐</button>}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        ) : <p className="vendor-app-empty">此日期沒有可申請的空位。</p>}
      </section>

      <section className="vendor-dashboard-card" id="vendor-applications" aria-labelledby="vendor-applications-title">
        <div className="vendor-dashboard-card-head">
          <h2 id="vendor-applications-title">我的進駐申請</h2>
        </div>
        {submitted && <p className="vendor-success" role="status">已送出進駐申請，等待校方審核。</p>}
        {applications.length === 0 ? <p className="vendor-app-empty">目前沒有進駐申請。</p> : (
          <ul className="vendor-application-records">
            {applications.map((application) => (
              <li key={application.id}>
                <div>
                  <strong><time dateTime={application.service_date}>{application.service_date}</time>・{application.location_name}・{slotLabels[application.slot]}</strong>
                  {application.reject_reason && <p>{application.reject_reason}</p>}
                </div>
                <span className={`vendor-app-status is-${application.status}`}>{statusLabels[application.status]}</span>
                {application.event_id &&
                  <Link className="btn btn-outline btn-sm"
                    href={`/vendor/orders?date=${application.service_date}#vendor-orders-${application.event_id}`}>場次訂單</Link>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {children}

      {selectedSlot && (
        <div className="vendor-modal-backdrop">
          <section className="vendor-modal" role="dialog" aria-modal="true" aria-labelledby="vendor-demo-apply-title"
            onKeyDown={(event) => { if (event.key === "Escape") closeDialog(); }}>
            <button className="vendor-modal-close" type="button" aria-label="關閉" autoFocus disabled={submitting}
              onClick={closeDialog}>×</button>
            <h2 id="vendor-demo-apply-title">申請進駐</h2>
            <p>{selectedSlot.service_date}・{selectedSlot.location_name}・{slotLabels[selectedSlot.slot]}</p>
            <p>{selectedSlot.start_time}–{selectedSlot.end_time}</p>
            <p className="vendor-app-empty">確認後會送出申請，由校方審核。</p>
            {submitError && <p className="vendor-modal-error" role="alert">{submitError}</p>}
            <form onSubmit={submitSelectedApplication} className="vendor-modal-actions">
              <button type="button" className="btn btn-outline" disabled={submitting} onClick={closeDialog}>取消</button>
              <button type="submit" className="btn btn-primary" disabled={submitting}>確認</button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
