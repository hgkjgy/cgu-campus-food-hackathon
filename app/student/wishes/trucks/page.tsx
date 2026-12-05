import { requirePageRole, studentLoginHref } from "../../../../backend/shared/page-auth";
import { WishPool } from "../../../../frontend/src/features/student/WishPool";

export default async function TruckWishesPage() {
  await requirePageRole("student", studentLoginHref("/student/wishes/trucks"));
  return <WishPool mode="trucks" />;
}
