import { NextRequest } from "next/server";
import { query } from "../../../../backend/shared/admin-db";
import { createSession, verifyPassword } from "../../../../backend/shared/admin-session";
import { failure, jsonBody, requireSameOrigin, success, HttpError } from "../../../../backend/shared/http";
import { z } from "zod";
import { userRoleSchema } from "../../../../contract/index";

const loginSchema = z.strictObject({ user_id: z.string().min(1), password: z.string().min(1) });

export async function POST(request: NextRequest) {
  try {
    requireSameOrigin(request);
    const parsed = loginSchema.safeParse(await jsonBody(request));
    if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", "請提供 user_id 與 password。");
    const result = await query("SELECT id, role, name, password_hash FROM users WHERE id = $1", [parsed.data.user_id]);
    const user = result.rows[0];
    if (!user || !(await verifyPassword(parsed.data.password, user.password_hash))) {
      throw new HttpError(401, "INVALID_CREDENTIALS", "帳號或密碼錯誤。");
    }
    const role = userRoleSchema.safeParse(user.role);
    if (!role.success) throw new HttpError(400, "VALIDATION_ERROR", "帳號角色格式錯誤。");
    await createSession(user.id);
    const vendor = await query("SELECT id FROM vendors WHERE user_id = $1", [user.id]);
    return success({ id: user.id, role: role.data, name: user.name, vendor_id: vendor.rows[0]?.id ?? null });
  } catch (error) {
    return failure(error);
  }
}
