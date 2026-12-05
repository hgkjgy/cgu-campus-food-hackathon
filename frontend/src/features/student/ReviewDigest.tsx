"use client";

import { useEffect, useState } from "react";
import { averageRating, type TruckProfile } from "./truck-profiles";

const shortDate = new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", month: "numeric", day: "numeric" });

type Reviews = TruckProfile["reviews"];
type LiveReviews = { state: "loading" | "error" } | { state: "ready"; reviews: Reviews; average: string };

// slug 即 vendor_id 的餐車讀 /api/reviews；其餘展示餐車沿用展示內容。
function useReviews(slug: string, reviews: Reviews, average: string): LiveReviews {
  const vendorId = slug.startsWith("vendor_") ? slug : null;
  const [live, setLive] = useState<LiveReviews>({ state: "loading" });
  useEffect(() => {
    if (!vendorId) return;
    const controller = new AbortController();
    fetch("/api/reviews?vendor_id=" + encodeURIComponent(vendorId), { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error("reviews " + response.status);
        const { data } = await response.json();
        if (!data || !Array.isArray(data.items)) throw new Error("reviews payload");
        // 只取公開欄位，不帶出學生或訂單資訊。
        const items: Reviews = data.items.map((item: Reviews[number]) => ({
          id: String(item.id), rating: Number(item.rating), comment: String(item.comment ?? ""), created_at: String(item.created_at),
        }));
        setLive({ state: "ready", reviews: items, average: typeof data.rating_average === "number" ? data.rating_average.toFixed(1) : "尚無評論" });
      })
      .catch(() => { if (!controller.signal.aborted) setLive({ state: "error" }); });
    return () => controller.abort();
  }, [vendorId]);
  return vendorId ? live : { state: "ready", reviews, average };
}

export function ReviewScore({ truck, variant }: { truck: TruckProfile; variant: "profile" | "card" }) {
  const live = useReviews(truck.slug, truck.reviews, averageRating(truck));
  const pending = live.state === "loading" ? "評論載入中…" : live.state === "error" ? "評論載入失敗" : null;
  if (variant === "card") {
    if (pending || live.state !== "ready") return <span role={live.state === "error" ? "alert" : undefined}>{pending}</span>;
    if (!live.reviews.length) return <span>尚無評論</span>;
    return <><span className="rating"><span aria-hidden="true">★</span> {live.average}</span><span>{live.reviews.length} 則評論</span></>;
  }
  if (pending || live.state !== "ready") return <a className="profile-score" href="#reviews">{pending}</a>;
  if (!live.reviews.length) return <a className="profile-score" href="#reviews">尚無評論</a>;
  return <a className="profile-score" href="#reviews">★ {live.average} <span> · {live.reviews.length} 則取餐後評論</span></a>;
}

export function ReviewDigest({ reviews: staticReviews, average: staticAverage, slug = "" }: Pick<TruckProfile, "reviews"> & { average: string; slug?: string }) {
  const [page, setPage] = useState(0);
  const live = useReviews(slug, staticReviews, staticAverage);
  if (live.state !== "ready") {
    return (
      <section id="reviews" className="review-digest" aria-label="取餐後評論">
        <header><h2>取餐後評論</h2></header>
        {live.state === "error" ? <p role="alert">評論載入失敗，請重新整理。</p> : <p>評論載入中…</p>}
      </section>
    );
  }
  const { reviews, average } = live;
  const pages = Math.ceil(reviews.length / 2);
  return (
    <section id="reviews" className="review-digest" aria-label="取餐後評論">
      <header><h2>取餐後評論</h2><span>共 {reviews.length} 則</span></header>
      {reviews.length > 0 ? <div className="digest-score"><b>{average}</b><span>★ ／ 5</span></div> : <p>尚無評論</p>}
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
