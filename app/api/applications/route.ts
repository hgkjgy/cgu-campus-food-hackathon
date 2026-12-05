import { NextRequest } from "next/server";
import { requireUser } from "../../../backend/shared/school-access";
import { failure, jsonBody, requireSameOrigin, success } from "../../../backend/shared/http";
import { createApplication, listApplications } from "../../../backend/features/applications/service";

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser(request);
    return success(await listApplications(user, request.nextUrl.searchParams.get("status") ?? undefined));
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    requireSameOrigin(request);
    const user = await requireUser(request, "vendor");
    return success(await createApplication(user, await jsonBody(request)), 201);
  } catch (error) {
    return failure(error);
  }
}
