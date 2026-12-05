import { NextRequest } from "next/server";
import { z } from "zod";
import { clearSession, requireUser } from "../../../../backend/shared/admin-session";
import { failure, HttpError, jsonBody, requireSameOrigin, success } from "../../../../backend/shared/http";

const logoutBodySchema = z.strictObject({});

export async function POST(request: NextRequest) {
  try {
    requireSameOrigin(request);
    await requireUser();
    const body = await jsonBody(request);
    const validation = logoutBodySchema.safeParse(body);
    if (!validation.success) {
      throw new HttpError(400, "VALIDATION_ERROR", "登出請求不得包含額外欄位。");
    }
    await clearSession();
    return success({ logged_out: true });
  } catch (error) {
    return failure(error);
  }
}
