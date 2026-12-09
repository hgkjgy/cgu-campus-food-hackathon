import { redirect } from "next/navigation";
import { loginOptions, type LoginSearchParams } from "../../../backend/shared/page-auth";

export default async function StudentLoginPage({ searchParams }: { searchParams: Promise<LoginSearchParams> }) {
  const { query } = loginOptions({ ...(await searchParams), role: "student" });
  redirect("/login?" + query);
}
