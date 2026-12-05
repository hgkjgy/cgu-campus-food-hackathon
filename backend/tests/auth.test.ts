import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { developmentAuthProvider } from "../shared/auth";

describe("development authentication provider", () => {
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
