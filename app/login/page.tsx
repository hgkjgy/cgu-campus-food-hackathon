import { localSchoolDemoPassword } from "../../backend/shared/local-school-demo";
import { safeStudentReturnTo } from "../../backend/shared/page-auth";
import { RoleLogin } from "../../frontend/src/features/auth/RoleLogin";

const roles = ["student", "vendor", "admin"] as const;

export default async function LoginPage({ searchParams }: {
  searchParams: Promise<{ role?: string | string[]; returnTo?: string | string[] }>;
}) {
  const { role, returnTo } = await searchParams;
  const initialRole = roles.find(item => item === role);
  return <RoleLogin initialRole={initialRole} returnTo={safeStudentReturnTo(returnTo)} demoPassword={await localSchoolDemoPassword()} />;
}
