import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { AuthenticatedUser } from "../features/vendors/profile";
import { getCurrentUserFromCookies } from "./auth";

/** 伺服器元件、layout、server action 取得目前身分；與 API 路由共用同一段邏輯。 */
export async function getPageUser(): Promise<AuthenticatedUser | null> {
  return getCurrentUserFromCookies(await cookies());
}

/** 受保護頁面：未登入或角色不符就導去登入頁。 */
export async function requirePageRole(role: AuthenticatedUser["role"], loginHref: string): Promise<AuthenticatedUser> {
  const user = await getPageUser();
  if (user?.role !== role) redirect(loginHref);
  return user;
}

export function studentLoginHref(returnTo: string): string {
  return "/login?" + new URLSearchParams({ role: "student", returnTo });
}

// 學生登入後可導回的頁面白名單；不符就回學生首頁，避免被帶去站外或任意路徑。
const studentReturnPattern = /^\/student\/(?:orders(?:\/history)?|calendar(?:\?date=\d{4}-\d{2}-\d{2})?|events\/(?:[\w-]|%[\dA-Fa-f]{2})+|wishes(?:\/trucks)?(?:#[\w-]+)?|trucks\/[\w-]+#menu)$/;

export function safeStudentReturnTo(value: unknown): string | undefined {
  return typeof value === "string" && studentReturnPattern.test(value) ? value : undefined;
}
