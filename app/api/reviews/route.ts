import type { NextRequest } from "next/server";
import { createReview, listVendorReviews } from "../../../backend/features/reviews/service";
import { developmentAuthProvider } from "../../../backend/shared/auth";
import { getDb } from "../../../backend/shared/db";
import { failure, HttpError, jsonBody, requireSameOrigin, success } from "../../../backend/shared/http";

export async function GET(request: NextRequest) {
  try {
    if (!await developmentAuthProvider.getCurrentUser(request)) throw new HttpError(401, "UNAUTHENTICATED", "請先登入。");
    return success(await listVendorReviews(await getDb(), request.nextUrl.searchParams.get("vendor_id")));
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await developmentAuthProvider.getCurrentUser(request);
    if (!user) throw new HttpError(401, "UNAUTHENTICATED", "請先登入。");
    if (user.role !== "student") throw new HttpError(403, "FORBIDDEN", "只有訂單持有人可以評論。");
    requireSameOrigin(request);
    return success(await createReview(await getDb(), user, await jsonBody(request)), 201);
  } catch (error) {
    return failure(error);
  }
}
