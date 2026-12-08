import { z } from "zod";
import {
  applicationStatusSchema,
  menuImportStatusSchema,
  orderStatusSchema,
  slotSchema,
  userRoleSchema,
} from "./enums";

const id = z.string().min(1);
const date = z.iso.date();
const timestamp = z.iso.datetime({ offset: true });
const money = z.int().positive();
const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const userSchema = z.strictObject({
  id,
  role: userRoleSchema,
  name: z.string().min(1),
});

export const locationSchema = z.strictObject({
  id,
  name: z.string().min(1),
});

export const slotDefinitionSchema = z.strictObject({
  id: slotSchema,
  start_time: timeOfDay,
  end_time: timeOfDay,
});

export const vendorSchema = z.strictObject({
  id,
  user_id: id,
  name: z.string().min(1),
});

export const applicationSchema = z.strictObject({
  id,
  vendor_id: id,
  location_id: id,
  service_date: date,
  slot: slotSchema,
  status: applicationStatusSchema,
  reject_reason: z.string().min(1).nullable(),
});

export const eventSchema = z.strictObject({
  id,
  application_id: id,
  vendor_id: id,
  location_id: id,
  service_date: date,
  slot: slotSchema,
});

export const menuItemSchema = z.strictObject({
  id,
  vendor_id: id,
  name: z.string().min(1),
  unit_price: money,
  // 商品備註與圖片皆可為 null；圖片為站內路徑或 data:image URL
  description: z.string().max(60).nullable(),
  photo_url: z.string().min(1).nullable(),
});

export const draftItemSchema = z.strictObject({
  name: z.string().min(1),
  unit_price: money.nullable(),
  warnings: z.array(z.string()),
});

export const menuImportSchema = z.strictObject({
  id,
  vendor_id: id,
  status: menuImportStatusSchema,
  draft_items: z.array(draftItemSchema),
  published_item_ids: z.array(id),
  created_at: timestamp,
});

export const wishCategorySchema = z.strictObject({
  id,
  name: z.string().min(1),
});

export const wishSchema = z.strictObject({
  id,
  category_id: id,
  student_id: id,
  created_at: timestamp,
});

export const orderSchema = z.strictObject({
  id,
  event_id: id,
  student_id: id,
  status: orderStatusSchema,
  collected_at: timestamp.nullable(),
  total_amount: money,
  created_at: timestamp,
});

export const orderItemSchema = z.strictObject({
  id,
  order_id: id,
  menu_item_id: id,
  item_name: z.string().min(1),
  unit_price: money,
  quantity: z.int().positive(),
});

export const reviewSchema = z.strictObject({
  id,
  order_id: id,
  rating: z.int().min(1).max(5),
  comment: z.string().max(300),
  created_at: timestamp,
});

export const expectedReportItemSchema = z.strictObject({
  menu_item_id: id,
  item_name: z.string().min(1),
  unit_price: money,
  quantity: z.int().positive(),
  total_amount: money,
});

export const expectedReportSchema = z.strictObject({
  event_id: id,
  order_count: z.int().nonnegative(),
  portion_count: z.int().nonnegative(),
  total_amount: z.int().nonnegative(),
  items: z.array(expectedReportItemSchema),
});

export const expectedWishRankingSchema = z.strictObject({
  category_id: id,
  vote_count: z.int().nonnegative(),
});

export const expectedReviewSummarySchema = z.strictObject({
  vendor_id: id,
  review_count: z.int().nonnegative(),
  rating_average: z.number().min(1).max(5).nullable(),
});

export const demoMetaSchema = z.strictObject({
  description: z.string(),
  timezone: z.literal("Asia/Taipei"),
  currency: z.literal("TWD"),
  reference_time: timestamp,
});

export const demoDataSchema = z.strictObject({
  meta: demoMetaSchema,
  users: z.array(userSchema),
  locations: z.array(locationSchema),
  slots: z.array(slotDefinitionSchema),
  vendors: z.array(vendorSchema),
  applications: z.array(applicationSchema),
  events: z.array(eventSchema),
  menu_items: z.array(menuItemSchema),
  menu_imports: z.array(menuImportSchema),
  wish_categories: z.array(wishCategorySchema),
  wishes: z.array(wishSchema),
  orders: z.array(orderSchema),
  order_items: z.array(orderItemSchema),
  reviews: z.array(reviewSchema),
  expected_reports: z.array(expectedReportSchema),
  expected_wish_ranking: z.array(expectedWishRankingSchema),
  expected_review_summaries: z.array(expectedReviewSummarySchema),
});

export type User = z.infer<typeof userSchema>;
export type ServiceLocation = z.infer<typeof locationSchema>;
export type SlotDefinition = z.infer<typeof slotDefinitionSchema>;
export type Vendor = z.infer<typeof vendorSchema>;
export type Application = z.infer<typeof applicationSchema>;
export type ServiceEvent = z.infer<typeof eventSchema>;
export type MenuItem = z.infer<typeof menuItemSchema>;
export type DraftItem = z.infer<typeof draftItemSchema>;
export type MenuImport = z.infer<typeof menuImportSchema>;
export type WishCategory = z.infer<typeof wishCategorySchema>;
export type Wish = z.infer<typeof wishSchema>;
export type Order = z.infer<typeof orderSchema>;
export type OrderItem = z.infer<typeof orderItemSchema>;
export type StudentOrderPickup = Pick<ServiceEvent, "service_date" | "slot"> &
  Pick<SlotDefinition, "start_time" | "end_time"> & { event_id: ServiceEvent["id"]; location_name: ServiceLocation["name"] };
export type Review = z.infer<typeof reviewSchema>;
// 學生訂單卡片的畫面推導：訂單狀態仍只有 reserved／collected，階段不寫入資料庫。
export type PickupStage = "accepted" | "preparing" | "ready" | "collected";
export type StudentOrderCard = StudentOrderPickup & {
  order_id: Order["id"];
  vendor_name: Vendor["name"];
  pickup_number: string;
  stage: PickupStage;
  review: Pick<Review, "rating" | "comment"> | null;
};
export type ExpectedReport = z.infer<typeof expectedReportSchema>;
export type ExpectedWishRanking = z.infer<typeof expectedWishRankingSchema>;
export type ExpectedReviewSummary = z.infer<typeof expectedReviewSummarySchema>;
export type DemoData = z.infer<typeof demoDataSchema>;
