import { randomUUID } from "node:crypto";
import { reviewSchema, vendorSchema, type Order, type Review } from "../../../contract";
import type { Db } from "../../shared/db";
import { HttpError } from "../../shared/http";
import type { AuthenticatedUser } from "../vendors/profile";

const reviewInput = reviewSchema.pick({ order_id: true, rating: true, comment: true });

export async function createReview(db: Db, user: AuthenticatedUser, input: unknown) {
  if (user.role !== "student") throw new HttpError(403, "FORBIDDEN", "只有訂單持有人可以評論。");
  const parsed = reviewInput.safeParse(input);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", "請選擇 1 至 5 星，留言最多 300 字。");
  const { order_id, rating, comment } = parsed.data;

  return db.transaction(async tx => {
    const { rows: [order] } = await tx.query<Pick<Order, "student_id" | "status">>(
      "SELECT student_id, status FROM orders WHERE id = $1 FOR UPDATE", [order_id],
    );
    if (!order) throw new HttpError(404, "NOT_FOUND", "找不到指定訂單。");
    if (order.student_id !== user.id) throw new HttpError(403, "FORBIDDEN", "只能評論自己的訂單。");
    if (order.status !== "collected") throw new HttpError(409, "REVIEW_NOT_ALLOWED", "確認取餐後即可留下評論。");

    const { rows: [review] } = await tx.query<Review>(`
      INSERT INTO reviews (id, order_id, rating, comment, created_at)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (order_id) DO NOTHING
      RETURNING id, order_id, rating, comment, created_at
    `, [randomUUID(), order_id, rating, comment, new Date().toISOString()]);
    if (!review) throw new HttpError(409, "REVIEW_ALREADY_EXISTS", "這筆訂單已經留下評論。");
    return review;
  });
}

type ReviewSummary = {
  vendor_id: string;
  review_count: number;
  rating_average: number | null;
  items: Pick<Review, "id" | "rating" | "comment" | "created_at">[];
};

export async function listVendorReviews(db: Db, vendorId: string | null): Promise<ReviewSummary> {
  if (!vendorSchema.shape.id.safeParse(vendorId).success) {
    throw new HttpError(400, "VALIDATION_ERROR", "請指定廠商。");
  }
  const { rows: [summary] } = await db.query<ReviewSummary>(`
    SELECT v.id AS vendor_id, count(r.id)::int AS review_count, avg(r.rating)::float8 AS rating_average,
      COALESCE(jsonb_agg(jsonb_build_object(
        'id', r.id, 'rating', r.rating, 'comment', r.comment, 'created_at', r.created_at
      ) ORDER BY r.created_at DESC, r.id) FILTER (WHERE r.id IS NOT NULL), '[]'::jsonb) AS items
    FROM vendors v
    LEFT JOIN events e ON e.vendor_id = v.id
    LEFT JOIN orders o ON o.event_id = e.id
    LEFT JOIN reviews r ON r.order_id = o.id
    WHERE v.id = $1 GROUP BY v.id
  `, [vendorId]);
  if (!summary) throw new HttpError(404, "NOT_FOUND", "找不到指定廠商。");
  return summary;
}
