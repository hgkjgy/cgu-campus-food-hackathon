import { randomUUID } from "node:crypto";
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
    // 接受邀請比照校方核准：同一交易建立已核准申請、場次與回覆，失敗時整批回滾；場地時段衝突由 events 的唯一限制擋下。
    return await db.transaction(async tx => {
      const { rows } = await tx.query<InvitationResponse>(
        `INSERT INTO invitation_responses (invitation_id, vendor_id, status, reason, responded_at)
         VALUES ($1, $2, $3, $4, now()) RETURNING ${columns}`,
        [invitationId, user.vendor_id, status, reason]);
      if (status === "accepted") {
        const applicationId = `application_${randomUUID()}`;
        await tx.query(
          `INSERT INTO applications (id, vendor_id, location_id, service_date, slot, status, reject_reason)
           VALUES ($1, $2, $3, $4, $5, 'approved', NULL)`,
          [applicationId, user.vendor_id, invitation.location_id, invitation.service_date, invitation.slot]);
        await tx.query(
          "INSERT INTO events (id, application_id, vendor_id, location_id, service_date, slot) VALUES ($1, $2, $3, $4, $5, $6)",
          [`event_${randomUUID()}`, applicationId, user.vendor_id, invitation.location_id, invitation.service_date, invitation.slot]);
      }
      return rows[0];
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      const { rows } = await db.query("SELECT 1 FROM invitation_responses WHERE invitation_id=$1", [invitationId]);
      if (rows.length) throw new HttpError(409, "ALREADY_RESPONDED", "這筆邀請已經回覆過了。");
      throw new HttpError(409, "SCHEDULE_CONFLICT", "這個場地與時段已有其他餐車進駐。");
    }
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
