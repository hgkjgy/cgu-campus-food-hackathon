"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Application, ApplicationStatus, ServiceLocation, Slot, SlotDefinition } from "../../../../contract";
import {
  listMyApplications, listScheduledEvents, submitApplication, type ScheduledEvent,
} from "../../services/applications";

type InvitationRow = Pick<Application, "id" | "service_date" | "slot"> & { location_name: string; message: string };

const slotLabels: Record<Slot, string> = { lunch: "午餐", dinner: "晚餐" };
const statusLabels: Record<ApplicationStatus, string> = {
  pending: "待審核",
  approved: "已核准",
  rejected: "已退回",
};
const errorMessage = (error: unknown, fallback: string) => error instanceof Error && error.message ? error.message : fallback;

export function VendorApplications({ today, initialDate, locations, slots, invitations }: {
  today: string;
  initialDate: string;
  locations: ServiceLocation[];
  slots: SlotDefinition[];
  invitations: InvitationRow[];
}) {
  const [applications, setApplications] = useState<Application[] | null>(null);
  const [eventIds, setEventIds] = useState<Record<string, string>>({});
  const [listError, setListError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [locationId, setLocationId] = useState(locations[0]?.id ?? "");
  const [serviceDate, setServiceDate] = useState(initialDate);
  const [slot, setSlot] = useState<Slot | "">(slots[0]?.id ?? "");
  const [scheduled, setScheduled] = useState<{ date: string; events: ScheduledEvent[] | null }>({ date: "", events: null });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const locationNames = new Map(locations.map(({ id, name }) => [id, name]));
  const locationName = (id: string) => locationNames.get(id) ?? "未知場地";
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(serviceDate);

  // 自家申請來自 GET /api/applications；已核准的申請再查當日場次，取得場次訂單連結。
  useEffect(() => {
    const controller = new AbortController();
    listMyApplications(controller.signal).then(async (rows) => {
      const dates = [...new Set(rows.filter((row) => row.status === "approved").map((row) => row.service_date))];
      const events = (await Promise.all(dates.map((date) =>
        listScheduledEvents(date, controller.signal).catch(() => [])))).flat();
      if (controller.signal.aborted) return;
      setEventIds(Object.fromEntries(events.map((event) => [event.application_id, event.id])));
      setApplications(rows);
      setListError("");
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setListError(errorMessage(error, "目前無法取得進駐申請，請稍後再試。"));
    });
    return () => controller.abort();
  }, [reloadKey]);

  useEffect(() => {
    if (!validDate) return;
    const controller = new AbortController();
    listScheduledEvents(serviceDate, controller.signal)
      .then((events) => setScheduled({ date: serviceDate, events }))
      .catch(() => { if (!controller.signal.aborted) setScheduled({ date: serviceDate, events: null }); });
    return () => controller.abort();
  }, [serviceDate, validDate, reloadKey]);

  const reload = useCallback(() => {
    setListError("");
    setReloadKey((key) => key + 1);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setNotice("");
    if (!locationId || !validDate || !slot) {
      setFormError("請選擇場地、日期與時段。");
      return;
    }
    if (serviceDate < today) {
      setFormError("申請日期不得早於今天。");
      return;
    }
    setSubmitting(true);
    setFormError("");
    try {
      const created = await submitApplication({ location_id: locationId, service_date: serviceDate, slot });
      setApplications((current) => [created, ...(current ?? []).filter((row) => row.id !== created.id)]);
      setNotice(`已送出 ${created.service_date}・${locationName(created.location_id)}・${slotLabels[created.slot]} 的進駐申請，等待校方審核。`);
      setReloadKey((key) => key + 1);
    } catch (error) {
      setFormError(errorMessage(error, "目前無法送出申請，請稍後再試。"));
    } finally {
      setSubmitting(false);
    }
  }

  const dayEvents = scheduled.date === serviceDate ? scheduled.events : null;
  const taken = dayEvents?.find((row) => row.location_id === locationId && row.slot === slot);
  const noOptions = locations.length === 0 || slots.length === 0;

  return (
    <div className="vendor-applications-content">
      <section className="vendor-dashboard-card" aria-labelledby="vendor-apply-title">
        <div className="vendor-dashboard-card-head">
          <div>
            <h2 id="vendor-apply-title">送出進駐申請</h2>
            <p>選擇場地、日期與時段，送出後由校方審核。</p>
          </div>
        </div>
        {noOptions ? <p className="vendor-app-empty">目前沒有可申請的場地或時段。</p> : (
          <form className="vendor-application-form" onSubmit={submit}>
            <label>場地
              <select value={locationId} onChange={(event) => setLocationId(event.target.value)} required>
                {locations.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <label>日期
              <input type="date" value={serviceDate} min={today} required
                onChange={(event) => setServiceDate(event.target.value)} />
            </label>
            <label>時段
              <select value={slot} onChange={(event) => setSlot(event.target.value as Slot)} required>
                {slots.map(({ id, start_time, end_time }) =>
                  <option key={id} value={id}>{slotLabels[id]}（{start_time}–{end_time}）</option>)}
              </select>
            </label>
            <button className="btn btn-primary" type="submit" disabled={submitting}>
              {submitting ? "送出中…" : "送出申請"}
            </button>
          </form>
        )}
        {formError && <p className="vendor-form-error" role="alert">{formError}</p>}
        {notice && <p className="vendor-success" role="status">{notice}</p>}
        {validDate && dayEvents && (
          <div className="vendor-day-schedule">
            <h3 className="vendor-availability-title"><time dateTime={serviceDate}>{serviceDate}</time> 已排定的餐車</h3>
            {dayEvents.length === 0 ? <p className="vendor-app-empty">當日所有場地與時段都還是空位。</p> : (
              <ul className="vendor-application-records">
                {dayEvents.map((row) => (
                  <li key={row.id}>
                    <div><strong>{locationName(row.location_id)}・{slotLabels[row.slot]}</strong></div>
                    <span className="vendor-app-status is-approved">{row.vendor_name}</span>
                  </li>
                ))}
              </ul>
            )}
            {taken && <p className="vendor-app-empty">這個場地與時段已有餐車進駐，仍可送出申請，但校方核准時會因衝突而無法通過。</p>}
          </div>
        )}
      </section>

      <section className="vendor-dashboard-card" id="vendor-applications" aria-labelledby="vendor-applications-title">
        <div className="vendor-dashboard-card-head">
          <h2 id="vendor-applications-title">我的進駐申請</h2>
          <button className="btn btn-outline btn-sm" type="button" onClick={reload}>重新整理</button>
        </div>
        {listError ? (
          <p className="vendor-form-error" role="alert">{listError}</p>
        ) : applications === null ? (
          <p className="vendor-app-empty" role="status">載入進駐申請中…</p>
        ) : applications.length === 0 ? (
          <p className="vendor-app-empty">目前沒有進駐申請。</p>
        ) : (
          <ul className="vendor-application-records">
            {applications.map((application) => {
              const eventId = eventIds[application.id];
              return (
                <li key={application.id}>
                  <div>
                    <strong><time dateTime={application.service_date}>{application.service_date}</time>・{locationName(application.location_id)}・{slotLabels[application.slot]}</strong>
                    {application.reject_reason && <p>退回原因：{application.reject_reason}</p>}
                  </div>
                  <span className={`vendor-app-status is-${application.status}`}>{statusLabels[application.status]}</span>
                  {eventId &&
                    <Link className="btn btn-outline btn-sm"
                      href={`/vendor/orders?date=${application.service_date}#vendor-orders-${eventId}`}>場次訂單</Link>}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="vendor-dashboard-card" id="vendor-invitations" aria-labelledby="vendor-invitations-title">
        <div className="vendor-dashboard-card-head"><h2 id="vendor-invitations-title">校方邀請</h2></div>
        {invitations.length === 0 ? <p className="vendor-app-empty">目前沒有邀請。</p> : (
          <ul className="vendor-application-records">
            {invitations.map((invitation) => (
              <li key={invitation.id}>
                <div>
                  <strong><time dateTime={invitation.service_date}>{invitation.service_date}</time>・{invitation.location_name}・{slotLabels[invitation.slot]}</strong>
                  <p>{invitation.message}</p>
                </div>
                <span className="vendor-app-status is-invited">展示邀請</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
