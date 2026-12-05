import type { NextRequest } from "next/server";
import type { AuthenticatedUser } from "../features/vendors/profile";

type SessionCookies = Pick<NextRequest["cookies"], "get">;

export interface AuthProvider {
  getCurrentUser(request: { cookies: Pick<NextRequest["cookies"], "get" | "has"> }): Promise<AuthenticatedUser | null>;
}

const developmentSessions: Record<string, AuthenticatedUser> = {
  vendor_session_001: { id: "vendor_user_001", role: "vendor" },
  vendor_session_002: { id: "vendor_user_002", role: "vendor" },
  student_session_001: { id: "student_001", role: "student" },
};

export function isOrderDevelopmentAuthEnabled(): boolean {
  return process.env.NODE_ENV === "development" && process.env.STUDENT_ORDERS_API_ENABLED === "1";
}

export const orderTestSessionCookie = "student_order_test_session";
export const orderTestAccounts = [
  { email: "student@cgu.example", sessionId: "student_session_001", studentId: "student_001" },
  { email: "student002@cgu.example", sessionId: "student_session_002", studentId: "student_002" },
];

/**
 * D 接通正式 session 後替換這個 provider。開發預設 session 只用於本機展示，
 * 授權依伺服器端 session 對應的 user id 判定，不接受 vendor_id 請求欄位。
 */
export const developmentAuthProvider: AuthProvider = {
  async getCurrentUser(request) {
    if (request.cookies.has("campusfood_session")) {
      const { currentUser } = await import("./admin-session");
      const verified = await currentUser();
      if (verified) return { id: verified.id, role: verified.role };
    }
    return getDevelopmentUser(request.cookies);
  },
};

function getDevelopmentUser(cookies: SessionCookies): AuthenticatedUser | null {
  const sessionId = cookies.get("vendor_session")?.value;
  return sessionId && Object.hasOwn(developmentSessions, sessionId) ? developmentSessions[sessionId] ?? null : null;
}

// 僅提供本機訂單共測。D 接通正式 session 後，由訂單路由和頁面共用正式身分來源。
export function getOrderDevelopmentUser(cookies: SessionCookies): AuthenticatedUser | null {
  if (!isOrderDevelopmentAuthEnabled()) return null;
  const testSession = cookies.get(orderTestSessionCookie)?.value;
  const account = orderTestAccounts.find(account => account.sessionId === testSession);
  if (account) return { id: account.studentId, role: "student" };
  if (testSession === "admin_session_001") return { id: "admin_001", role: "admin" };
  return getDevelopmentUser(cookies);
}
