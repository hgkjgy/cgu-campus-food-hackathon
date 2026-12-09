import type { NextRequest } from "next/server";
import { getDishProposalPhoto } from "../../../../../backend/features/dish-proposals/service";
import { getDb } from "../../../../../backend/shared/db";
import { failure } from "../../../../../backend/shared/http";
import { requireUser } from "../../../../../backend/shared/school-access";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireUser(request, "student");
    const { id } = await params;
    const photo = await getDishProposalPhoto(await getDb(), id);
    return new Response(Uint8Array.from(Buffer.from(photo.data, "base64")), {
      headers: { "Content-Type": photo.type, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
    });
  } catch (error) {
    return failure(error);
  }
}
