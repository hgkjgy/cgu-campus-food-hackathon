export type SessionUser = { id: string; role: "student" | "vendor" | "admin"; name: string; vendor_id: string | null };

export const roleHomes: Record<SessionUser["role"], string> = {
  student: "/student/calendar",
  vendor: "/vendor/dashboard",
  admin: "/admin/applications",
};

function post(path: string, payload: Record<string, string>) {
  return fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    cache: "no-store",
    body: JSON.stringify(payload),
  });
}

/** 呼叫 POST /api/auth/login；失敗時丟出帶後端訊息的 Error，不會假裝成功。 */
export async function loginWithPassword(userId: string, password: string): Promise<SessionUser> {
  let response: Response;
  try {
    response = await post("/api/auth/login", { user_id: userId, password });
  } catch {
    throw new Error("無法連線，請稍後再試。");
  }
  const result = await response.json().catch(() => null) as { data?: SessionUser; error?: { message?: string } } | null;
  if (!response.ok || !result?.data) throw new Error(result?.error?.message || "登入失敗，請再試一次。");
  return result.data;
}

/** 呼叫 POST /api/auth/logout；本來就沒登入（401）也視為已登出。 */
export async function logoutSession(): Promise<void> {
  const response = await post("/api/auth/logout", {});
  if (!response.ok && response.status !== 401) throw new Error("登出失敗，請再試一次。");
  // 本機共測留下的開發用 cookie 一併清掉，避免登出後又被認成測試身分
  for (const name of ["vendor_session", "student_order_test_session"]) {
    document.cookie = `${name}=; Path=/; SameSite=Lax; Max-Age=0`;
  }
}
