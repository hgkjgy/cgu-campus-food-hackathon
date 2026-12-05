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
  return "/student/login?" + new URLSearchParams({ returnTo });
}
