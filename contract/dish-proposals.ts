import { z } from "zod";

export const dishPhotoLimit = 5 * 1024 * 1024;
export const dishPhotoTypes = ["image/jpeg", "image/png", "image/webp"] as const;
export const dishBudgets = ["60 元以下", "61–79 元", "80–100 元", "101–120 元", "121 元以上"] as const;
export const dishMeals = ["午餐", "下午茶", "晚餐"] as const;

export const createDishProposalSchema = z.strictObject({
  category_id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(32),
  budget: z.enum(dishBudgets).or(z.literal("")).default(""),
  meal: z.enum(dishMeals).or(z.literal("")).default(""),
  note: z.string().trim().max(120).default(""),
});

export const dishProposalSchema = createDishProposalSchema.extend({
  id: z.uuid(),
  photo_url: z.string().nullable(),
  support_count: z.int().nonnegative(),
  has_supported: z.boolean(),
  created_at: z.iso.datetime(),
});

export const normalizeDishName = (value: string) => value.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
export type DishProposal = z.infer<typeof dishProposalSchema>;
