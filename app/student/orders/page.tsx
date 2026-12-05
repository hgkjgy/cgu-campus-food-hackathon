import { requirePageRole, studentLoginHref } from "../../../backend/shared/page-auth";
import { StudentOrders } from "../../../frontend/src/features/student/StudentOrders";
import { loadStudentOrderCards } from "./load-pickups";

export default async function StudentOrdersRoute() {
  await requirePageRole("student", studentLoginHref("/student/orders"));
  return <StudentOrders view="week" loadCardsAction={loadStudentOrderCards} />;
}
