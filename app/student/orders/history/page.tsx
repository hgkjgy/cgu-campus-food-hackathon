import { isOrderDevelopmentAuthEnabled } from "../../../../backend/shared/auth";
import { StudentOrders } from "../../../../frontend/src/features/student/StudentOrders";
import { StudentOrdersGate } from "../../../../frontend/src/features/student/StudentOrdersGate";
import { loadStudentOrderPickups } from "../load-pickups";

export default function StudentOrderHistoryRoute() {
  if (isOrderDevelopmentAuthEnabled()) return <StudentOrders view="history" loadPickupsAction={loadStudentOrderPickups} />;
  return (
    <StudentOrdersGate returnTo="/student/orders/history">
      <StudentOrders view="history" />
    </StudentOrdersGate>
  );
}
