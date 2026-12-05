"use client";
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import type { ApplicationStatus } from "../../../../contract/enums";
import { resolveVendorName, resolveLocationName, type CampusDirectory } from "./campus-directory";
import { ApplicationAlreadyReviewedError, periodLabel, overlapWindow, readEvents, reviewApplication, type ReviewItem } from "./schedule-data";

export const statusLabels: Record<ApplicationStatus, string> = { pending: "待審核", approved: "已核准", rejected: "已退回" };
type Props = { item: ReviewItem; demo: boolean; directory: CampusDirectory; close: () => void; refreshList: (message: string) => void };
export default function ReviewDialog({ item, demo, directory, close, refreshList }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [schedule, setSchedule] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const name = resolveVendorName(directory, item), site = resolveLocationName(directory, item);
  const pending = item.status === "pending";
  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { element?.close(); };
  }, []);
  useEffect(() => {
    if (!pending) return;
    const controller = new AbortController();
    readEvents(item.service_date, demo, controller.signal).then(events => {
      if (controller.signal.aborted) return;
      const conflict = events.find(row => overlapWindow(item, row, demo));
      setSchedule(conflict ? "排程衝突，" + site + "在 " + overlapWindow(item, conflict, demo) + " 已有「" + resolveVendorName(directory, conflict) + "」出攤。" : "");
    }).catch(() => { if (!controller.signal.aborted) setSchedule("無法確認當日排程，請關閉後再試。"); });
    return () => controller.abort();
  }, [pending, item, demo, site, directory]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!pending || saving || (!rejecting && schedule !== "")) return;
    if (rejecting && !reason.trim()) { setError("請填寫退回理由。"); return; }
    setSaving(true); setError("");
    try {
      await reviewApplication(item, rejecting ? { status: "rejected", reject_reason: reason.trim() } : { status: "approved" }, demo);
      refreshList(rejecting ? name + "的申請已退回。" : name + "已核准並建立場次。");
    } catch (cause) {
      if (cause instanceof ApplicationAlreadyReviewedError) {
        refreshList(name + "的申請已審核，清單已更新。");
        return;
      }
      setError(cause instanceof Error ? cause.message : "審核失敗，請再試一次。");
      setSaving(false);
    }
  }
  const facts = [["餐車", name], ["申請編號", item.id], ["進駐日期", item.service_date], ["場地", site], ["時段", periodLabel(item.slot, demo)], ["狀態", statusLabels[item.status]]];
  if (item.reject_reason) facts.push(["退回理由", item.reject_reason]);
  return <dialog ref={dialog} aria-labelledby="review-title" onCancel={e => { e.preventDefault(); if (!saving) close(); }}>
    <div className="dialog-inner"><header className="panel-head"><h2 id="review-title">進駐申請</h2><button className="close" aria-label="關閉申請明細" onClick={close} disabled={saving}>×</button></header>
      <dl className="facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {pending && <form onSubmit={submit}>
        {rejecting && <label className="field">退回理由（必填）<textarea rows={3} value={reason} required onChange={e => setReason(e.target.value)} disabled={saving} /></label>}
        <p className="warning" role="status">{error || (schedule ?? "正在確認當日排程…")}</p>
        <div className="actions">
          <button className={"button " + (!rejecting ? "reject" : "")} type="button" onClick={() => { setRejecting(!rejecting); setError(""); }} disabled={saving}>{rejecting ? "返回明細" : "退回申請"}</button>
          <button className={"button " + (rejecting ? "reject" : "primary")} type="submit" disabled={saving || (!rejecting && schedule !== "")}>{saving ? "送出中…" : rejecting ? "確認退回" : "核准並建立場次"}</button>
        </div>
      </form>}
    </div>
  </dialog>;
}
