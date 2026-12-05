import { requireUser } from "../../../../backend/shared/admin-session";
import { failure, success } from "../../../../backend/shared/http";

export async function GET() {
  try {
    const user = await requireUser();
    return success({ id: user.id, role: user.role, name: user.name, vendor_id: user.vendor_id });
  } catch (error) {
    return failure(error);
  }
}
