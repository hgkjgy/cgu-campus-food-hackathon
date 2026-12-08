import { redirect } from "next/navigation";
import { safeStudentReturnTo, studentLoginHref } from "../../../backend/shared/page-auth";

// 學生獨立登入畫面已移除，統一使用共用登入頁；保留此路徑轉址，舊連結不會失效。
export default async function StudentLoginPage({ searchParams }: { searchParams: Promise<{ returnTo?: string | string[] }> }) {
  const returnTo = safeStudentReturnTo((await searchParams).returnTo);
  redirect(returnTo ? studentLoginHref(returnTo) : "/login?role=student");
}
