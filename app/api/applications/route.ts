import { NextRequest } from "next/server";
import { requireUser } from "../../../backend/shared/school-access";
import { failure, success } from "../../../backend/shared/http";
import { listApplications } from "../../../backend/features/applications/service";

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser(request);
    return success(await listApplications(user, request.nextUrl.searchParams.get("status") ?? undefined));
  } catch (error) {
    return failure(error);
  }
}
