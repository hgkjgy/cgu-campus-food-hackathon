import type { NextRequest } from "next/server";
import type { AuthenticatedUser } from "../features/vendors/profile";
import { developmentAuthProvider } from "./auth";
import { getDb } from "./db";
import { HttpError } from "./http";

export type AuthUser = AuthenticatedUser & { vendor_id: string | null };

export async function requireUser(request: NextRequest, role?: AuthenticatedUser["role"]): Promise<AuthUser> {
  const user = await developmentAuthProvider.getCurrentUser(request);
  if (!user?.id) throw new HttpError(401, "UNAUTHENTICATED", "請先登入。");
  if (role && user.role !== role) throw new HttpError(403, "FORBIDDEN", "目前帳號無權操作此功能。");
  if (user.role !== "vendor") return { ...user, vendor_id: null };

  const db = await getDb();
  const { rows } = await db.query<{ id: string }>("SELECT id FROM vendors WHERE user_id = $1", [user.id]);
  return { ...user, vendor_id: rows[0]?.id ?? null };
}
