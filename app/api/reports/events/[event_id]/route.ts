import type { NextRequest } from "next/server";
import { getEventReport } from "../../../../../backend/features/reports/service";
import { developmentAuthProvider } from "../../../../../backend/shared/auth";
import { getDb } from "../../../../../backend/shared/db";
import { failure, HttpError, success } from "../../../../../backend/shared/http";

export async function GET(request: NextRequest, { params }: { params: Promise<{ event_id: string }> }) {
  try {
    const user = await developmentAuthProvider.getCurrentUser(request);
    if (!user) throw new HttpError(401, "UNAUTHENTICATED", "請先登入。");
    const { event_id } = await params;
    return success(await getEventReport(await getDb(), user, event_id));
  } catch (error) {
    return failure(error);
  }
}
