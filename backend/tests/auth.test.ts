import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { developmentAuthProvider } from "../shared/auth";

describe("development authentication provider", () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it.each([
    ["student_order_test_session=student_session_002", { id: "student_002", role: "student" }],
    ["student_order_test_session=admin_session_001", { id: "admin_001", role: "admin" }],
    ["vendor_session=vendor_session_001", { id: "vendor_user_001", role: "vendor" }],
  ] as const)("開發 cookie %s 在非正式模式有效，正式模式一律無效", async (cookie, user) => {
    const request = new NextRequest("http://localhost/api/orders", { headers: { cookie } });
    await expect(developmentAuthProvider.getCurrentUser(request)).resolves.toEqual(user);
    vi.stubEnv("NODE_ENV", "production");
    await expect(developmentAuthProvider.getCurrentUser(request)).resolves.toBeNull();
  });

  it("不認對照表以外的值（含物件原型上的鍵）", async () => {
    for (const cookie of ["vendor_session=constructor", "student_order_test_session=vendor_session_001"]) {
      const request = new NextRequest("http://localhost/api/orders", { headers: { cookie } });
      await expect(developmentAuthProvider.getCurrentUser(request)).resolves.toBeNull();
    }
  });

  it("maps the server-side test session to vendor 甲", async () => {
    const request = new NextRequest("http://localhost/api/vendors/me", {
      headers: { cookie: "vendor_session=vendor_session_001" },
    });
    await expect(developmentAuthProvider.getCurrentUser(request)).resolves.toEqual({
      id: "vendor_user_001",
      role: "vendor",
    });
  });

  it("keeps vendor 乙 separate and rejects missing sessions", async () => {
    const vendorRequest = new NextRequest("http://localhost/api/vendors/me", {
      headers: { cookie: "vendor_session=vendor_session_002" },
    });
    const anonymousRequest = new NextRequest("http://localhost/api/vendors/me");

    await expect(developmentAuthProvider.getCurrentUser(vendorRequest)).resolves.toEqual({
      id: "vendor_user_002",
      role: "vendor",
    });
    await expect(developmentAuthProvider.getCurrentUser(anonymousRequest)).resolves.toBeNull();
  });

  it("maps the student test session to a student role", async () => {
    const request = new NextRequest("http://localhost/api/vendors/me", {
      headers: { cookie: "vendor_session=student_session_001" },
    });
    await expect(developmentAuthProvider.getCurrentUser(request)).resolves.toEqual({
      id: "student_001",
      role: "student",
    });
  });
});
