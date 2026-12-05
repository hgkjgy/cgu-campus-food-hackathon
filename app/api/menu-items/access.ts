import type { NextRequest } from "next/server";
import { developmentAuthProvider, getOrderDevelopmentUser } from "../../../backend/shared/auth";
import { HttpError } from "../../../backend/shared/http";

export async function requireMenuUser(request: NextRequest, vendorOnly = false) {
  const user = await developmentAuthProvider.getCurrentUser(request) ?? getOrderDevelopmentUser(request.cookies);
  if (!user) throw new HttpError(401, "UNAUTHENTICATED", "請先登入。");
  if (vendorOnly && user.role !== "vendor") {
    throw new HttpError(403, "FORBIDDEN", "只有廠商可以管理商品。");
  }
  return user;
}
