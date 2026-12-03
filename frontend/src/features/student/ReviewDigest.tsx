"use client";

import { useState } from "react";
import type { TruckProfile } from "./truck-profiles";

const shortDate = new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", month: "numeric", day: "numeric" });

export function ReviewDigest({ reviews, average }: Pick<TruckProfile, "reviews"> & { average: string }) {
  const [page, setPage] = useState(0);
  const pages = Math.ceil(reviews.length / 2);
  return (
    <section id="reviews" className="review-digest" aria-label="取餐後評論">
      <header><h2>取餐後評論</h2><span>共 {reviews.length} 則</span></header>
      <div className="digest-score"><b>{average}</b>{reviews.length > 0 && <span>★ ／ 5</span>}</div>
      <div aria-live="polite">
        {reviews.slice(page * 2, page * 2 + 2).map(review => (
          <article key={review.id}>
            <div><b aria-label={review.rating + " 星"}>{"★".repeat(review.rating)}</b><time dateTime={review.created_at}>{shortDate.format(new Date(review.created_at))}</time></div>
            <p>{review.comment}</p>
          </article>
        ))}
      </div>
      {pages > 1 && <nav aria-label="評論分頁">
        <button aria-label="上一頁評論" disabled={page === 0} onClick={() => setPage(page - 1)}>‹</button>
        <span>{page + 1} / {pages}</span>
        <button aria-label="下一頁評論" disabled={page + 1 === pages} onClick={() => setPage(page + 1)}>›</button>
      </nav>}
    </section>
  );
}
