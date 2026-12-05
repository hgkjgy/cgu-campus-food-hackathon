import { z } from "zod";
import type { AuthUser } from "../../shared/school-access";
import { getDb, isUniqueViolation } from "../../shared/db";
import { HttpError } from "../../shared/http";
import { invitations } from "./demo-workspace";

const respondSchema = z.strictObject({
  status: z.enum(["accepted", "declined"]),
  reason: z.string().trim().max(200).optional(),
});
const columns = "invitation_id, status, reason, responded_at";

export type InvitationResponse = {
  invitation_id: string;
  status: "accepted" | "declined";
  reason: string | null;
  responded_at: string;
};

export async function respondInvitation(user: AuthUser, invitationId: string, input: Record<string, unknown>) {
  if (user.role !== "vendor" || !user.vendor_id) throw new HttpError(403, "FORBIDDEN", "只有廠商可以回覆邀請。");
  const invitation = invitations.find(row => row.id === invitationId);
  if (!invitation) throw new HttpError(404, "NOT_FOUND", "找不到這筆邀請。");
  if (invitation.vendor_id !== user.vendor_id) throw new HttpError(403, "FORBIDDEN", "這筆邀請不屬於目前餐車。");
  const parsed = respondSchema.safeParse(input);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", "回覆內容格式錯誤。");
  const { status } = parsed.data;
  const reason = status === "declined" && parsed.data.reason ? parsed.data.reason : null;
  if (status === "accepted" && parsed.data.reason) throw new HttpError(400, "VALIDATION_ERROR", "接受邀請時不需填寫理由。");
  const db = await getDb();
  try {
    const { rows } = await db.query<InvitationResponse>(
      `INSERT INTO invitation_responses (invitation_id, vendor_id, status, reason, responded_at)
       VALUES ($1, $2, $3, $4, now()) RETURNING ${columns}`,
      [invitationId, user.vendor_id, status, reason]);
    return rows[0];
  } catch (error) {
    if (isUniqueViolation(error)) throw new HttpError(409, "ALREADY_RESPONDED", "這筆邀請已經回覆過了。");
    throw error;
  }
}

export async function listInvitationResponses(vendorId: string) {
  const db = await getDb();
  const { rows } = await db.query<InvitationResponse>(
    `SELECT ${columns} FROM invitation_responses WHERE vendor_id=$1`, [vendorId]);
  return rows;
}

export async function listResponsesFor(invitationIds: string[]) {
  if (invitationIds.length === 0) return [];
  const db = await getDb();
  const { rows } = await db.query<InvitationResponse>(
    `SELECT ${columns} FROM invitation_responses WHERE invitation_id = ANY($1::text[])`, [invitationIds]);
  return rows;
}
