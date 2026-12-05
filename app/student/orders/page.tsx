import { isOrderDevelopmentAuthEnabled } from "../../../backend/shared/auth";
import { StudentOrders } from "../../../frontend/src/features/student/StudentOrders";
import { StudentOrdersGate } from "../../../frontend/src/features/student/StudentOrdersGate";
import { loadStudentOrderPickups } from "./load-pickups";

export default function StudentOrdersRoute() {
  if (isOrderDevelopmentAuthEnabled()) return <StudentOrders view="week" loadPickupsAction={loadStudentOrderPickups} />;
  return <StudentOrdersGate returnTo="/student/orders"><StudentOrders view="week" /></StudentOrdersGate>;
}
