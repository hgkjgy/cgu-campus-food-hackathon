import Link from "next/link";
import { AdminLoginForm } from "../../../frontend/src/features/auth/AdminAccess";
import "../../../frontend/src/features/auth/role-login.css";

export const metadata = { title: "校方帳號登入｜校園餐車" };

export default function Page() {
  return <main className="role-login-panel">
    <h1>校方帳號登入</h1>
    <AdminLoginForm />
    <Link href="/login" className="role-text-button">返回角色選擇</Link>
  </main>;
}
