"use client";

import { useState, type FormEvent } from "react";
import type { Slot } from "../../../../contract";

type Invitation = { id: string; service_date: string; slot: Slot; location_name: string; message: string };
type Response = { invitation_id: string; status: "accepted" | "declined"; reason: string | null };

const slotLabels: Record<Slot, string> = { lunch: "午餐 11:00–14:00", dinner: "晚餐 17:00–20:00" };

export function VendorInvitations({ invitations, initialResponses }: { invitations: Invitation[]; initialResponses: Response[] }) {
  const [responses, setResponses] = useState(() => new Map(initialResponses.map(row => [row.invitation_id, row])));
  const [pending, setPending] = useState<{ invitation: Invitation; status: Response["status"] } | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function open(invitation: Invitation, status: Response["status"]) {
    setPending({ invitation, status });
    setReason("");
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pending || saving) return;
    setSaving(true);
    setError("");
    try {
      const body = pending.status === "declined" && reason.trim() ? { status: pending.status, reason: reason.trim() } : { status: pending.status };
      const response = await fetch(`/api/invitations/${encodeURIComponent(pending.invitation.id)}/respond`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => null) as { data?: Response; error?: { message?: string } } | null;
      if (!response.ok || !payload?.data) throw new Error(payload?.error?.message || "目前無法回覆邀請，請稍後再試。");
      const saved = payload.data;
      setResponses(current => new Map(current).set(saved.invitation_id, saved));
      setPending(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "目前無法回覆邀請，請稍後再試。");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="vendor-dashboard-card" id="vendor-invitations" aria-labelledby="vendor-invitations-title">
      <div className="vendor-dashboard-card-head">
        <h2 id="vendor-invitations-title">校方邀請</h2>
        <span className="vendor-count-pill">{invitations.filter(row => !responses.has(row.id)).length} 則待回覆</span>
      </div>
      {invitations.length === 0 ? <p className="vendor-app-empty">目前沒有邀請。</p> : (
        <ul className="vendor-application-records">
          {invitations.map(invitation => {
            const answer = responses.get(invitation.id);
            return (
              <li key={invitation.id}>
                <div>
                  <strong><time dateTime={invitation.service_date}>{invitation.service_date}</time>・{invitation.location_name}・{slotLabels[invitation.slot]}</strong>
                  <p>{invitation.message}</p>
                  {answer?.reason && <p className="vendor-app-empty">婉拒原因：{answer.reason}</p>}
                </div>
                {answer ? (
                  <span className={`vendor-app-status is-${answer.status}`}>{answer.status === "accepted" ? "已接受" : "已婉拒"}</span>
                ) : (
                  <div className="vendor-invite-actions">
                    <button className="btn btn-accept btn-sm" type="button" onClick={() => open(invitation, "accepted")}>接受</button>
                    <button className="btn btn-danger btn-sm" type="button" onClick={() => open(invitation, "declined")}>婉拒</button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {pending && (
        <div className="vendor-modal-backdrop">
          <section className="vendor-modal" role="dialog" aria-modal="true" aria-labelledby="vendor-invite-title"
            onKeyDown={event => { if (event.key === "Escape" && !saving) setPending(null); }}>
            <button className="vendor-modal-close" type="button" aria-label="關閉" disabled={saving} autoFocus onClick={() => setPending(null)}>×</button>
            <h2 id="vendor-invite-title">{pending.status === "accepted" ? "接受校方邀請" : "婉拒校方邀請"}</h2>
            <p>{pending.invitation.service_date}・{pending.invitation.location_name}・{slotLabels[pending.invitation.slot]}</p>
            <form onSubmit={submit}>
              {pending.status === "declined" && (
                <label>婉拒原因（選填）<textarea value={reason} maxLength={200} rows={3} disabled={saving} onChange={event => setReason(event.target.value)} /></label>
              )}
              {error && <p className="vendor-modal-error" role="alert">{error}</p>}
              <div className="vendor-modal-actions">
                <button className="btn btn-outline" type="button" disabled={saving} onClick={() => setPending(null)}>取消</button>
                <button className={`btn ${pending.status === "accepted" ? "btn-primary" : "btn-danger"}`} type="submit" disabled={saving}>
                  {saving ? "送出中…" : pending.status === "accepted" ? "確認接受" : "確認婉拒"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}
