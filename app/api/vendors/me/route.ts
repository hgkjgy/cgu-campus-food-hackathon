import { NextRequest, NextResponse } from "next/server";
import { createVendorProfileService, VendorProfileError } from "../../../../backend/features/vendors/profile";
import { pgliteVendorRepository } from "../../../../backend/features/vendors/profile-repository";
import { developmentAuthProvider } from "../../../../backend/shared/auth";
import { failure, HttpError, requireSameOrigin } from "../../../../backend/shared/http";

const service = createVendorProfileService(pgliteVendorRepository);

function errorResponse(error: unknown) {
  if (error instanceof HttpError) return failure(error);
  if (error instanceof VendorProfileError) {
    const status = error.code === "FORBIDDEN" ? 403 : error.code === "NOT_FOUND" ? 404 : 400;
    return NextResponse.json({ error: { code: error.code, message: error.message } }, { status });
  }
  return NextResponse.json({ error: { code: "INTERNAL_ERROR", message: "目前無法處理廠商資料。" } }, { status: 500 });
}

export async function GET(request: NextRequest) {
  const user = await developmentAuthProvider.getCurrentUser(request);
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHENTICATED", message: "請先登入。" } }, { status: 401 });
  }
  try {
    return NextResponse.json({ data: await service.getMe(user) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: NextRequest) {
  const user = await developmentAuthProvider.getCurrentUser(request);
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHENTICATED", message: "請先登入。" } }, { status: 401 });
  }
  try {
    requireSameOrigin(request);
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || !("name" in body) || typeof body.name !== "string") {
      return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "請提供餐車名稱。" } }, { status: 400 });
    }
    return NextResponse.json({ data: await service.updateMe(user, body.name) });
  } catch (error) {
    return errorResponse(error);
  }
}
