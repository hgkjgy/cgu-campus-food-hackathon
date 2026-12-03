import { OrdersPage } from "../../../frontend/src/features/student/StudentPages";
import { StudentOrdersGate } from "../../../frontend/src/features/student/StudentOrdersGate";

export default function StudentOrdersRoute() {
  return <StudentOrdersGate><OrdersPage /></StudentOrdersGate>;
}
