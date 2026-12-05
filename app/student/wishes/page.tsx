import { WishPool } from "../../../frontend/src/features/student/WishPool";

export const dynamic = "force-dynamic";

export default function StudentWishesRoute() {
  return <WishPool mode="categories" useWishesApi={process.env.STUDENT_WISHES_API_ENABLED === "1"} />;
}
