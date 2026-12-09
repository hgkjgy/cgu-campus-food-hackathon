import { randomUUID } from "node:crypto";
import {
  createDishProposalSchema,
  dishPhotoLimit,
  dishPhotoTypes,
  normalizeDishName,
  type DishProposal,
} from "../../../contract/dish-proposals";
import { isUniqueViolation, type Db } from "../../shared/db";
import { HttpError } from "../../shared/http";

type DishPhoto = { type: (typeof dishPhotoTypes)[number]; data: string };
type ProposalRow = Omit<DishProposal, "photo_url" | "created_at"> & { has_photo: boolean; created_at: Date | string };

export async function listDishProposals(db: Db, studentId: string): Promise<DishProposal[]> {
  const { rows } = await db.query<ProposalRow>(`
    SELECT p.id, p.category_id, p.name, p.budget, p.meal, p.note, p.created_at,
      p.photo_type IS NOT NULL AS has_photo,
      count(s.student_id)::int AS support_count,
      coalesce(bool_or(s.student_id = $1), false) AS has_supported
    FROM dish_proposals p
    LEFT JOIN dish_proposal_supports s ON s.proposal_id = p.id
    GROUP BY p.id
    ORDER BY p.created_at DESC, p.id DESC
  `, [studentId]);

  return rows.map(({ has_photo, created_at, ...dish }) => ({
    ...dish,
    photo_url: has_photo ? `/api/dish-proposals/${dish.id}/photo` : null,
    created_at: new Date(created_at).toISOString(),
  }));
}

export async function readDishPhoto(photo: File): Promise<DishPhoto> {
  const type = dishPhotoTypes.find(value => value === photo.type);
  if (!type || photo.size === 0 || photo.size > dishPhotoLimit) {
    throw new HttpError(400, "INVALID_DISH_PHOTO", "請上傳 5 MB 以內的 JPG、PNG 或 WebP 圖片。");
  }

  const bytes = Buffer.from(await photo.arrayBuffer());
  const hasImageSignature = {
    "image/jpeg": bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])),
    "image/png": bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    "image/webp": bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP",
  };
  if (!hasImageSignature[type]) throw new HttpError(400, "INVALID_DISH_PHOTO", "圖片內容與檔案格式不符。");
  return { type, data: bytes.toString("base64") };
}

export async function createDishProposal(db: Db, studentId: string, input: unknown, photo: DishPhoto | null) {
  const parsed = createDishProposalSchema.safeParse(input);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", "請確認菜名、餐點種類及提案欄位。");
  const { category_id, name, budget, meal, note } = parsed.data;
  const nameKey = normalizeDishName(name);
  if (!nameKey) throw new HttpError(400, "VALIDATION_ERROR", "請填寫菜名。");

  const id = randomUUID();
  try {
    await db.transaction(async tx => {
      const { rows } = await tx.query<{ id: string }>(`
        INSERT INTO dish_proposals (id, category_id, name, name_key, budget, meal, note, photo_type, photo_data)
        SELECT $1, id, $2, $3, $4, $5, $6, $7, $8 FROM wish_categories WHERE id = $9
        RETURNING id
      `, [id, name, nameKey, budget, meal, note, photo?.type ?? null, photo?.data ?? null, category_id]);
      if (!rows.length) throw new HttpError(404, "CATEGORY_NOT_FOUND", "找不到餐點種類。");
      await tx.query("INSERT INTO dish_proposal_supports (proposal_id, student_id) VALUES ($1, $2)", [id, studentId]);
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new HttpError(409, "DISH_PROPOSAL_EXISTS", "已有相同菜名，可以直接支持原提議。");
    throw error;
  }
  return { id };
}

export async function setDishProposalSupport(db: Db, studentId: string, id: string, supported: boolean) {
  await db.transaction(async tx => {
    const { rows } = await tx.query("SELECT id FROM dish_proposals WHERE id = $1", [id]);
    if (!rows.length) throw new HttpError(404, "DISH_PROPOSAL_NOT_FOUND", "找不到餐點提案。");
    if (supported) {
      await tx.query(`
        INSERT INTO dish_proposal_supports (proposal_id, student_id) VALUES ($1, $2)
        ON CONFLICT (proposal_id, student_id) DO NOTHING
      `, [id, studentId]);
    } else {
      await tx.query("DELETE FROM dish_proposal_supports WHERE proposal_id = $1 AND student_id = $2", [id, studentId]);
    }
  });
  return { id, has_supported: supported };
}

export async function getDishProposalPhoto(db: Db, id: string): Promise<DishPhoto> {
  const { rows: [photo] } = await db.query<DishPhoto>(`
    SELECT photo_type AS type, photo_data AS data FROM dish_proposals WHERE id = $1 AND photo_type IS NOT NULL
  `, [id]);
  if (!photo) throw new HttpError(404, "DISH_PHOTO_NOT_FOUND", "找不到餐點照片。");
  return photo;
}
