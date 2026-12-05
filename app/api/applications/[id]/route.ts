import { NextRequest } from "next/server";
import { requireUser } from "../../../../backend/shared/school-access";
import { failure, jsonBody, requireSameOrigin, success } from "../../../../backend/shared/http";
import { reviewApplication } from "../../../../backend/features/applications/service";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request);
    await requireUser(request, "admin");
    const { id } = await params;
    return success(await reviewApplication(id, await jsonBody(request)));
  } catch (error) {
    return failure(error);
  }
}
