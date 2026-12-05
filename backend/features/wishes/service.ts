import { randomUUID } from "node:crypto";
import { wishCategorySchema } from "../../../contract";
import type { Db } from "../../shared/db";
import { HttpError } from "../../shared/http";
import type { AuthenticatedUser } from "../vendors/profile";

type WishState = { category_id: string; has_wished: boolean; vote_count: number };
type Queryable = Pick<Db, "query">;

// 學生身分只取自登入狀態；請求內容只提供種類識別碼。
function studentIdOf(user: AuthenticatedUser): string {
  if (user.role !== "student") throw new HttpError(403, "FORBIDDEN", "只有學生可以許願。");
  return user.id;
}

function categoryIdOf(value: unknown): string {
  const parsed = wishCategorySchema.shape.id.safeParse(value);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", "請指定餐車種類。");
  return parsed.data;
}

async function requireCategory(tx: Queryable, categoryId: string): Promise<void> {
  const { rows } = await tx.query("SELECT 1 FROM wish_categories WHERE id = $1", [categoryId]);
  if (!rows.length) throw new HttpError(404, "CATEGORY_NOT_FOUND", "找不到指定的餐車種類。");
}

async function countVotes(tx: Queryable, categoryId: string): Promise<number> {
  const { rows: [row] } = await tx.query<{ vote_count: number }>(
    "SELECT count(*)::int AS vote_count FROM wishes WHERE category_id = $1", [categoryId],
  );
  return row?.vote_count ?? 0;
}

export async function createWish(db: Db, user: AuthenticatedUser, input: Record<string, unknown>): Promise<WishState> {
  const studentId = studentIdOf(user);
  // 多餘欄位（例如 student_id）一律拒絕，避免誤以為可以替別人許願。
  if (Object.keys(input).some(key => key !== "category_id")) {
    throw new HttpError(400, "VALIDATION_ERROR", "只接受 category_id。");
  }
  const categoryId = categoryIdOf(input.category_id);
  return db.transaction(async tx => {
    await requireCategory(tx, categoryId);
    // 一人一類一票由 wishes 的 UNIQUE (student_id, category_id) 把關，同時送出也只會寫入一筆。
    const { rows } = await tx.query(`
      INSERT INTO wishes (id, category_id, student_id, created_at)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (student_id, category_id) DO NOTHING
      RETURNING id
    `, [randomUUID(), categoryId, studentId, new Date().toISOString()]);
    if (!rows.length) throw new HttpError(409, "WISH_ALREADY_EXISTS", "你已經對這個種類許過願。");
    return { category_id: categoryId, has_wished: true, vote_count: await countVotes(tx, categoryId) };
  });
}

export async function deleteWish(db: Db, user: AuthenticatedUser, rawCategoryId: string): Promise<WishState> {
  const studentId = studentIdOf(user);
  const categoryId = categoryIdOf(rawCategoryId);
  return db.transaction(async tx => {
    const { rows } = await tx.query(
      "DELETE FROM wishes WHERE student_id = $1 AND category_id = $2 RETURNING id", [studentId, categoryId],
    );
    if (!rows.length) throw new HttpError(404, "WISH_NOT_FOUND", "你沒有對這個種類許願。");
    return { category_id: categoryId, has_wished: false, vote_count: await countVotes(tx, categoryId) };
  });
}
