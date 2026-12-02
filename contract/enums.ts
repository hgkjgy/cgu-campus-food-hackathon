import { z } from "zod";

export const applicationStatusSchema = z.enum(["pending", "approved", "rejected"]);
export type ApplicationStatus = z.infer<typeof applicationStatusSchema>;

export const orderStatusSchema = z.enum(["reserved", "collected"]);
export type OrderStatus = z.infer<typeof orderStatusSchema>;

export const menuImportStatusSchema = z.enum(["draft", "published"]);
export type MenuImportStatus = z.infer<typeof menuImportStatusSchema>;

export const slotSchema = z.enum(["lunch", "dinner"]);
export type Slot = z.infer<typeof slotSchema>;

export const userRoleSchema = z.enum(["admin", "vendor", "student"]);
export type UserRole = z.infer<typeof userRoleSchema>;
