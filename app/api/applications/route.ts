import { NextRequest } from "next/server";
import { requireUser } from "../../../backend/shared/admin-session";
import { failure, jsonBody, requireSameOrigin, success, HttpError } from "../../../backend/shared/http";
import { createApplication, listApplications } from "../../../backend/features/applications/service";

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser();
    if (user.role === "student") throw new HttpError(403, "FORBIDDEN", "學生無法查看申請。");
    return success(await listApplications(user, request.nextUrl.searchParams.get("status") ?? undefined));
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    requireSameOrigin(request);
    const user = await requireUser("vendor");
    return success(await createApplication(user, await jsonBody(request)), 201);
  } catch (error) {
    return failure(error);
  }
}
