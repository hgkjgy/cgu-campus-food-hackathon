"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { StudentOrdersApiError, submitOrderReview } from "./student-orders-api";

export function StudentOrderReview({ orderId, onReviewed }: { orderId: string; onReviewed: (reviewId: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const [rating, setRating] = useState("");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!rating || busy) return;
    setBusy(true);
    setError("");
    try {
      const review = await submitOrderReview(orderId, Number(rating), comment);
      dialog.current?.close();
      onReviewed(review.id);
    } catch (cause) {
      if (cause instanceof StudentOrdersApiError && cause.code === "REVIEW_ALREADY_EXISTS") onReviewed("");
      setError(cause instanceof Error ? cause.message : "評論送出失敗，請重試。");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button className="btn btn-outline" type="button" onClick={() => dialog.current?.showModal()}>填寫評論</button>
    <dialog ref={dialog} className="student-review-dialog" aria-labelledby={heading}
      onCancel={event => { if (busy) event.preventDefault(); }}>
      <button type="button" className="drawer-close" aria-label="關閉評論" disabled={busy}
        onClick={() => dialog.current?.close()}>×</button>
      <h2 id={heading}>填寫評論</h2>
      <form onSubmit={submit}>
        <p>訂單 {orderId}</p>
        <label>星等 <select required value={rating} disabled={busy} onChange={event => setRating(event.target.value)}>
          <option value="">選擇星等</option>
          {[5, 4, 3, 2, 1].map(star => <option key={star} value={star}>{star} 星</option>)}
        </select></label>
        <label>留言（選填）<textarea maxLength={300} value={comment} disabled={busy}
          onChange={event => setComment(event.target.value)} /></label>
        {error && <p role="alert">{error}</p>}
        <div className="student-order-review-buttons">
          <button className="btn btn-outline" type="button" disabled={busy} onClick={() => dialog.current?.close()}>取消</button>
          <button className="btn btn-primary" type="submit" disabled={busy || !rating}>{busy ? "送出中…" : "送出評論"}</button>
        </div>
      </form>
    </dialog>
  </>;
}
