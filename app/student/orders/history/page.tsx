import { requirePageRole, studentLoginHref } from "../../../../backend/shared/page-auth";
import { StudentOrders } from "../../../../frontend/src/features/student/StudentOrders";
import { loadStudentOrderCards } from "../load-pickups";

export default async function StudentOrderHistoryRoute() {
  await requirePageRole("student", studentLoginHref("/student/orders/history"));
  return <StudentOrders view="history" loadCardsAction={loadStudentOrderCards} />;
}
