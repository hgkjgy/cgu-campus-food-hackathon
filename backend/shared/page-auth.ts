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

const roleOptions = ["student", "vendor", "admin"] as const;
const studentReturnPattern = /^\/student\/(?:orders(?:\/history)?(?:#[\w-]+)?|calendar(?:\?date=\d{4}-\d{2}-\d{2})?|events\/(?:[\w-]|%[\dA-Fa-f]{2})+|wishes(?:\/trucks)?(?:#[\w-]+)?|trucks\/[\w-]+#menu)$/;

export type LoginSearchParams = { role?: string | string[]; returnTo?: string | string[] };

export function loginOptions({ role, returnTo }: LoginSearchParams) {
  const initialRole = roleOptions.find(option => role === option);
  const destination = typeof returnTo === "string" && studentReturnPattern.test(returnTo) ? returnTo : undefined;
  const query = new URLSearchParams();
  if (initialRole) query.set("role", initialRole);
  if (destination) query.set("returnTo", destination);
  return { initialRole, returnTo: destination, query };
}

export function studentLoginHref(returnTo?: string): string {
  return "/login?" + loginOptions({ role: "student", returnTo }).query;
}
