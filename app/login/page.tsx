import { localSchoolDemoPassword } from "../../backend/shared/local-school-demo";
import { RoleLogin } from "../../frontend/src/features/auth/RoleLogin";

export default async function LoginPage() {
  return <RoleLogin demoPassword={await localSchoolDemoPassword()} />;
}
