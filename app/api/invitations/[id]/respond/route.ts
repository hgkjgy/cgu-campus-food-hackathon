import { NextRequest } from "next/server";
import { requireUser } from "../../../../../backend/shared/school-access";
import { failure, jsonBody, requireSameOrigin, success } from "../../../../../backend/shared/http";
import { respondInvitation } from "../../../../../backend/features/vendors/invitations";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request);
    const user = await requireUser(request, "vendor");
    const { id } = await params;
    return success(await respondInvitation(user, id, await jsonBody(request)), 201);
  } catch (error) {
    return failure(error);
  }
}
