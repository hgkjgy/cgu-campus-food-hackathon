import { StudentOrders } from "../../../../frontend/src/features/student/StudentOrders";
import { StudentOrdersGate } from "../../../../frontend/src/features/student/StudentOrdersGate";

export default function StudentOrderHistoryRoute() {
  return (
    <StudentOrdersGate returnTo="/student/orders/history">
      <StudentOrders view="history" />
    </StudentOrdersGate>
  );
}
