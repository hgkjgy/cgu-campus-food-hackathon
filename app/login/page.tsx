import { localSchoolDemoPassword } from "../../backend/shared/local-school-demo";
import { loginOptions, type LoginSearchParams } from "../../backend/shared/page-auth";
import { RoleLogin } from "../../frontend/src/features/auth/RoleLogin";

export default async function LoginPage({ searchParams }: { searchParams: Promise<LoginSearchParams> }) {
  const { initialRole, returnTo } = loginOptions(await searchParams);
  return <RoleLogin initialRole={initialRole} returnTo={returnTo} demoPassword={await localSchoolDemoPassword()} />;
}
