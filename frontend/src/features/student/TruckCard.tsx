import Link from "next/link";
import { averageRating, type TruckProfile } from "./truck-profiles";

export function TruckCard({ truck }: { truck: TruckProfile }) {
  const { name, photoDescription, photoClass, category, location, signature, reviews, eventId } = truck;
  const href = `/student/trucks/${truck.slug}`;
  return (
    <article className="event-card truck-card" aria-label={name}>
      <div className={`calendar-truck-photo ${photoClass}`} role="img" aria-label={photoDescription} />
      <div className="event-card-body">
        <div className="event-card-top">
          <span className="time-pill">{category}</span>
          {eventId ? <span className="available-pill"><span />可預訂</span> : <span className="preview-label">展示餐車</span>}
        </div>
        <h3>{name}</h3>
        <p className="event-location">{location}</p>
        <div className="event-meta">
          <span className="rating"><span aria-hidden="true">★</span> {averageRating(truck)}</span>
          <span>{reviews.length} 則評論</span>
        </div>
        <p className="truck-signature"><strong>招牌菜色</strong>{signature}</p>
        <div className="card-actions">
          <Link className="btn btn-primary" href={href}>查看菜單 →</Link>
          <Link className="btn btn-secondary" href={href + "#reviews"}>查看評論</Link>
        </div>
      </div>
    </article>
  );
}
