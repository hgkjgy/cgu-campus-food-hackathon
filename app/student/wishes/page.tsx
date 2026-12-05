import { requirePageRole, studentLoginHref } from "../../../backend/shared/page-auth";
import { WishPool } from "../../../frontend/src/features/student/WishPool";

export default async function StudentWishesRoute() {
  await requirePageRole("student", studentLoginHref("/student/wishes"));
  return <WishPool mode="categories" />;
}
