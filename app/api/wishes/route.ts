import type { NextRequest } from "next/server";
import { createWish } from "../../../backend/features/wishes/service";
import { getDb } from "../../../backend/shared/db";
import { failure, jsonBody, requireSameOrigin, success } from "../../../backend/shared/http";
import { requireUser } from "../../../backend/shared/school-access";

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser(request, "student");
    requireSameOrigin(request);
    return success(await createWish(await getDb(), user, await jsonBody(request)), 201);
  } catch (error) {
    return failure(error);
  }
}
