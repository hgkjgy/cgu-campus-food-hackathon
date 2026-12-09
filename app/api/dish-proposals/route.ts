import type { NextRequest } from "next/server";
import { dishPhotoLimit } from "../../../contract/dish-proposals";
import { createDishProposal, listDishProposals, readDishPhoto } from "../../../backend/features/dish-proposals/service";
import { getDb } from "../../../backend/shared/db";
import { failure, HttpError, requireTrustedOrigin, success } from "../../../backend/shared/http";
import { requireUser } from "../../../backend/shared/school-access";

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser(request, "student");
    return success(await listDishProposals(await getDb(), user.id));
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser(request, "student");
    requireTrustedOrigin(request);
    if (!request.headers.get("content-type")?.toLowerCase().startsWith("multipart/form-data;")) {
      throw new HttpError(400, "INVALID_CONTENT_TYPE", "請使用餐點提案上傳表單。");
    }
    if (Number(request.headers.get("content-length")) > dishPhotoLimit + 64 * 1024) {
      throw new HttpError(413, "DISH_FORM_TOO_LARGE", "餐點提案表單超過大小限制。");
    }
    const form = await request.formData().catch(() => {
      throw new HttpError(400, "VALIDATION_ERROR", "無法讀取餐點提案表單。");
    });
    const upload = form.get("photo");
    if (typeof upload === "string") throw new HttpError(400, "INVALID_DISH_PHOTO", "請上傳圖片檔案。");
    const fields = {
      category_id: form.get("category_id"),
      name: form.get("name"),
      budget: form.get("budget") ?? undefined,
      meal: form.get("meal") ?? undefined,
      note: form.get("note") ?? undefined,
    };
    const photo = upload ? await readDishPhoto(upload) : null;
    return success(await createDishProposal(await getDb(), user.id, fields, photo), 201);
  } catch (error) {
    return failure(error);
  }
}
