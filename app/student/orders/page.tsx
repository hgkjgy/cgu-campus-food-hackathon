import { StudentOrders } from "../../../frontend/src/features/student/StudentOrders";
import { StudentOrdersGate } from "../../../frontend/src/features/student/StudentOrdersGate";

export default function StudentOrdersRoute() {
  return <StudentOrdersGate returnTo="/student/orders"><StudentOrders view="week" /></StudentOrdersGate>;
}
