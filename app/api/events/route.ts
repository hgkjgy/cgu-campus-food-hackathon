import { NextRequest } from "next/server";
import { requireUser } from "../../../backend/shared/admin-session";
import { failure, success } from "../../../backend/shared/http";
import { listEvents } from "../../../backend/features/events/service";

export async function GET(request: NextRequest) {
  try {
    await requireUser();
    return success(await listEvents(request.nextUrl.searchParams.get("service_date")));
  } catch (error) {
    return failure(error);
  }
}
