import { localSchoolDemoPassword } from "../../../backend/shared/local-school-demo";
import { RoleLogin } from "../../../frontend/src/features/auth/RoleLogin";

export const metadata = { title: "校方帳號登入｜校園餐車" };

export default async function Page() {
  return <RoleLogin initialRole="admin" demoPassword={await localSchoolDemoPassword()} />;
}
