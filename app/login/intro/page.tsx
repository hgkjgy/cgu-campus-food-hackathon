import { loginOptions, type LoginSearchParams } from "../../../backend/shared/page-auth";
import { redirect } from "next/navigation";

export default async function LoginIntroPage({ searchParams }: { searchParams: Promise<LoginSearchParams> }) {
  const { query } = loginOptions(await searchParams);
  redirect(query.size ? "/login?" + query : "/login");
}
