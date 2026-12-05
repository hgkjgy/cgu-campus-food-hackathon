import { redirect } from "next/navigation";
import { currentUser } from "../../backend/shared/admin-session";
import { AdminLogoutButton } from "../../frontend/src/features/auth/AdminAccess";
import "../../frontend/src/features/auth/role-login.css";

export const metadata = { title: "校方帳號｜校園餐車" };

export default async function Page() {
  const user = await currentUser();
  if (user?.role !== "admin") redirect("/admin/login");
  return <main className="role-login-panel">
    <h1>校方帳號</h1>
    <p>{user.name}（{user.id}）</p>
    <AdminLogoutButton />
  </main>;
}
