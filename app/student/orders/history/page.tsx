import { StudentOrders } from "../../../../frontend/src/features/student/StudentOrders";
import { StudentOrdersGate } from "../../../../frontend/src/features/student/StudentOrdersGate";

export default function StudentOrderHistoryRoute() {
  if (process.env.STUDENT_ORDERS_API_ENABLED === "1") return <StudentOrders view="history" useOrdersApi />;
  return (
    <StudentOrdersGate returnTo="/student/orders/history">
      <StudentOrders view="history" useOrdersApi={false} />
    </StudentOrdersGate>
  );
}
