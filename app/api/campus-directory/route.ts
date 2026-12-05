import { requireUser } from "../../../backend/shared/admin-session";
import { getDb } from "../../../backend/shared/db/index";
import { failure, success } from "../../../backend/shared/http";

export async function GET(): Promise<Response> {
  try {
    await requireUser("admin");
    const db = await getDb();
    const vendors = await db.query<{ id: string; name: string }>("SELECT id, name FROM vendors ORDER BY id");
    const locations = await db.query<{ id: string; name: string }>("SELECT id, name FROM locations ORDER BY id");
    return success({ vendors: vendors.rows, locations: locations.rows });
  } catch (error) {
    return failure(error);
  }
}
