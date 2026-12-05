import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { localSchoolDemoPassword } from "./local-school-demo";

const requestHeaders = new Headers();
vi.mock("next/headers", () => ({ headers: async () => requestHeaders }));

const generated = randomBytes(24).toString("base64url");

beforeEach(() => {
  requestHeaders.set("host", "localhost");
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("LOCAL_SCHOOL_DEMO_PASSWORD", generated);
  vi.stubEnv("SEED_ACCOUNT_PASSWORD", generated);
});

afterEach(() => vi.unstubAllEnvs());

it.each(["localhost", "127.0.0.1:3000", "[::1]:3000"])("開發環境從 %s 開啟可取得自動產生的密碼", async host => {
  requestHeaders.set("host", host);
  expect(await localSchoolDemoPassword() === generated).toBe(true);
});

it.each(["production", "test"] as const)("%s 即使使用本機網址也不提供展示密碼", async mode => {
  vi.stubEnv("NODE_ENV", mode);
  expect(await localSchoolDemoPassword()).toBeUndefined();
});

it("從外部網址開啟時不提供展示密碼", async () => {
  requestHeaders.set("host", "campus.example:3000");
  expect(await localSchoolDemoPassword()).toBeUndefined();
});

it("本機自訂的登入密碼不會出現在展示畫面", async () => {
  vi.stubEnv("SEED_ACCOUNT_PASSWORD", randomBytes(24).toString("base64url"));
  expect(await localSchoolDemoPassword()).toBeUndefined();
  vi.stubEnv("LOCAL_SCHOOL_DEMO_PASSWORD", undefined);
  expect(await localSchoolDemoPassword()).toBeUndefined();
});
