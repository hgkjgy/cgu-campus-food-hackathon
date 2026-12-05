import { requireUser } from "../../../backend/shared/admin-session";
import { getDb } from "../../../backend/shared/db";
import { failure, success } from "../../../backend/shared/http";

export async function GET() {
  try {
    const user = await requireUser();
    const db = await getDb();
    const { rows } = await db.query(
      `SELECT c.id, c.name, count(w.id)::int AS vote_count,
              coalesce(bool_or(w.student_id = $1), false) AS has_wished
       FROM wish_categories c LEFT JOIN wishes w ON w.category_id = c.id
       GROUP BY c.id, c.name ORDER BY vote_count DESC, c.id`,
      [user.role === "student" ? user.id : null],
    );
    return success(rows);
  } catch (error) {
    return failure(error);
  }
}
