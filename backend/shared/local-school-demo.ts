import { headers } from "next/headers";

export async function localSchoolDemoPassword(): Promise<string | undefined> {
  const demo = process.env.LOCAL_SCHOOL_DEMO_PASSWORD;
  if (process.env.NODE_ENV !== "development" || !demo || demo !== process.env.SEED_ACCOUNT_PASSWORD) return;
  const host = (await headers()).get("host") ?? "";
  if (/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host)) return demo;
}
