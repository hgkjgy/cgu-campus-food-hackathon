import type { NextRequest } from "next/server";
import type { AuthenticatedUser } from "../features/vendors/profile";

type SessionCookies = Pick<NextRequest["cookies"], "get">;

export interface AuthProvider {
  getCurrentUser(request: { cookies: Pick<NextRequest["cookies"], "get" | "has"> }): Promise<AuthenticatedUser | null>;
}

export const sessionCookieName = "campusfood_session";

// 開發用 cookie：只在非正式模式（本機共測、自動測試）有效，正式模式一律不認。
const developmentCookies: Record<string, Record<string, AuthenticatedUser>> = {
  student_order_test_session: {
    student_session_001: { id: "student_001", role: "student" },
    student_session_002: { id: "student_002", role: "student" },
    admin_session_001: { id: "admin_001", role: "admin" },
  },
  vendor_session: {
    vendor_session_001: { id: "vendor_user_001", role: "vendor" },
    vendor_session_002: { id: "vendor_user_002", role: "vendor" },
    student_session_001: { id: "student_001", role: "student" },
  },
};

function getDevelopmentUser(cookies: SessionCookies): AuthenticatedUser | null {
  if (process.env.NODE_ENV === "production") return null;
  for (const [cookieName, sessions] of Object.entries(developmentCookies)) {
    const sessionId = cookies.get(cookieName)?.value;
    if (sessionId && Object.hasOwn(sessions, sessionId)) return sessions[sessionId] ?? null;
  }
  return null;
}

/**
 * 全站唯一的身分來源：先認正式登入的 campusfood_session（查 sessions 表），
 * 只有非正式模式才退回開發用 cookie。伺服器元件沒有 request 時傳 `await cookies()`。
 * 授權一律依這裡回傳的 user id 判定，不接受請求欄位裡的身分。
 */
export async function getCurrentUserFromCookies(cookies: SessionCookies): Promise<AuthenticatedUser | null> {
  const token = cookies.get(sessionCookieName)?.value;
  if (token) {
    const { userForToken } = await import("./admin-session");
    const verified = await userForToken(token);
    if (verified) return { id: verified.id, role: verified.role };
  }
  return getDevelopmentUser(cookies);
}

export const developmentAuthProvider: AuthProvider = {
  getCurrentUser(request) {
    return getCurrentUserFromCookies(request.cookies);
  },
};
