import { StudentOrders } from "../../../../frontend/src/features/student/StudentOrders";
import { StudentOrdersGate } from "../../../../frontend/src/features/student/StudentOrdersGate";
import { loadStudentOrderPickups } from "../load-pickups";

export default function StudentOrderHistoryRoute() {
  if (process.env.STUDENT_ORDERS_API_ENABLED === "1") return <StudentOrders view="history" loadPickupsAction={loadStudentOrderPickups} />;
  return (
    <StudentOrdersGate returnTo="/student/orders/history">
      <StudentOrders view="history" />
    </StudentOrdersGate>
  );
}
