import type { NextRequest } from "next/server";
import { setDishProposalSupport } from "../../../../../backend/features/dish-proposals/service";
import { getDb } from "../../../../../backend/shared/db";
import { failure, requireTrustedOrigin, success } from "../../../../../backend/shared/http";
import { requireUser } from "../../../../../backend/shared/school-access";

type DishRoute = { params: Promise<{ id: string }> };

async function changeSupport(request: NextRequest, { params }: DishRoute, supported: boolean) {
  try {
    const user = await requireUser(request, "student");
    requireTrustedOrigin(request);
    const { id } = await params;
    return success(await setDishProposalSupport(await getDb(), user.id, id, supported));
  } catch (error) {
    return failure(error);
  }
}

export function PUT(request: NextRequest, context: DishRoute) {
  return changeSupport(request, context, true);
}

export function DELETE(request: NextRequest, context: DishRoute) {
  return changeSupport(request, context, false);
}
