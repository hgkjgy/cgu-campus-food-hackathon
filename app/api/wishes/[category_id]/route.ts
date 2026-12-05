import type { NextRequest } from "next/server";
import { deleteWish } from "../../../../backend/features/wishes/service";
import { getDb } from "../../../../backend/shared/db";
import { failure, requireSameOrigin, success } from "../../../../backend/shared/http";
import { requireUser } from "../../../../backend/shared/school-access";

export async function DELETE(request: NextRequest, context: { params: Promise<{ category_id: string }> }) {
  try {
    const user = await requireUser(request, "student");
    requireSameOrigin(request);
    const { category_id } = await context.params;
    return success(await deleteWish(await getDb(), user, category_id));
  } catch (error) {
    return failure(error);
  }
}
