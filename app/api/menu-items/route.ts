import type { NextRequest } from "next/server";
import { createMenuItem, listMenuItems } from "../../../backend/features/menu/service";
import { getDb } from "../../../backend/shared/db";
import { failure, jsonBody, requireSameOrigin, success } from "../../../backend/shared/http";
import { requireMenuUser } from "./access";

export async function GET(request: NextRequest) {
  try {
    const user = await requireMenuUser(request);
    const eventId = request.nextUrl.searchParams.get("event_id");
    return success(await listMenuItems(await getDb(), user, eventId));
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireMenuUser(request, true);
    requireSameOrigin(request);
    const input = await jsonBody(request);
    return success(await createMenuItem(await getDb(), user.id, input), 201);
  } catch (error) {
    return failure(error);
  }
}
