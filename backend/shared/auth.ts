import type { NextRequest } from "next/server";
import type { AuthenticatedUser } from "../features/vendors/profile";

export interface AuthProvider {
  getCurrentUser(request: NextRequest): Promise<AuthenticatedUser | null>;
}

const developmentSessions: Record<string, AuthenticatedUser> = {
  vendor_session_001: { id: "vendor_user_001", role: "vendor" },
  vendor_session_002: { id: "vendor_user_002", role: "vendor" },
  student_session_001: { id: "student_001", role: "student" },
};

/**
 * D 接通正式 session 後替換這個 provider。開發預設 session 只用於本機展示，
 * 授權依伺服器端 session 對應的 user id 判定，不接受 vendor_id 請求欄位。
 */
export const developmentAuthProvider: AuthProvider = {
  async getCurrentUser(request) {
    const sessionId = request.cookies.get("vendor_session")?.value;
    return sessionId ? developmentSessions[sessionId] ?? null : null;
  },
};
