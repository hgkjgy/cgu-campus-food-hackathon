import Link from "next/link";
import { ReviewScore } from "./ReviewDigest";
import type { TruckProfile } from "./truck-profiles";

export function TruckCard({ truck }: { truck: TruckProfile }) {
  const { name, photoDescription, photoClass, category, location, signature, eventId } = truck;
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
          <ReviewScore truck={truck} variant="card" />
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
