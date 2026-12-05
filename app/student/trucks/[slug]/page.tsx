import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePageRole } from "../../../../backend/shared/page-auth";
import { StudentShell } from "../../../../frontend/src/features/student/StudentShell";
import { averageRating, trucks } from "../../../../frontend/src/features/student/truck-profiles";
import { MenuOrder } from "../../../../frontend/src/features/student/MenuOrder";
import { ReviewDigest } from "../../../../frontend/src/features/student/ReviewDigest";
import "./profile.css";

export default async function TruckPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await requirePageRole("student", "/student/login");
  const truck = trucks.find(item => item.slug === slug);
  if (!truck) notFound();
  const signature = truck.menu.find(item => item.name === truck.signature);
  const average = averageRating(truck);

  return (
    <StudentShell activePage="calendar" campusPreview>
      <div className="truck-profile">
        <Link className="profile-back" href="/student/calendar">← 餐車行事曆</Link>
        <header className="profile-cover">
          <div className="profile-copy">
            <span className="profile-category">{truck.category}</span>
            <h1>{truck.name}</h1>
            <p>{truck.location}</p>
            <a className="profile-score" href="#reviews">★ {average} <span> · {truck.reviews.length} 則取餐後評論</span></a>
            <div className="profile-actions">
              <a className="btn btn-primary" href="#menu">選餐與預訂 ↓</a>
            </div>
          </div>
          <figure className="profile-photo">
            <Image src={truck.signaturePhoto} alt={truck.signature + "示意圖"} fill sizes="(max-width: 660px) 92vw, 47vw" loading="eager" />
            <figcaption><small>招牌菜色</small><strong>{truck.signature}</strong>{signature && <span>NT$ {signature.unit_price}</span>}</figcaption>
          </figure>
        </header>
        <MenuOrder key={slug} slug={slug} menu={truck.menu}>
          <ReviewDigest reviews={truck.reviews} average={average} />
        </MenuOrder>
      </div>
    </StudentShell>
  );
}
