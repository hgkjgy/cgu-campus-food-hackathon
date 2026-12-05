import type { NextRequest } from "next/server";
import { updateMenuItem } from "../../../../backend/features/menu/service";
import { getDb } from "../../../../backend/shared/db";
import { failure, jsonBody, requireSameOrigin, success } from "../../../../backend/shared/http";
import { requireMenuUser } from "../access";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireMenuUser(request, true);
    requireSameOrigin(request);
    const input = await jsonBody(request);
    const { id } = await context.params;
    return success(await updateMenuItem(await getDb(), user.id, id, input));
  } catch (error) {
    return failure(error);
  }
}
