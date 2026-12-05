import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { GET, PATCH } from "../../app/api/vendors/me/route";

describe("GET/PATCH /api/vendors/me", () => {
  it("returns 401 without a server-side session", async () => {
    const response = await GET(new NextRequest("http://localhost/api/vendors/me"));
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: { code: "UNAUTHENTICATED", message: "請先登入。" },
    });
  });

  it("returns the authenticated vendor profile", async () => {
    const request = new NextRequest("http://localhost/api/vendors/me", {
      headers: { cookie: "vendor_session=vendor_session_001" },
    });
    const response = await GET(request);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ data: { id: "vendor_001" } });
  });

  it("rejects a blank vendor name", async () => {
    const request = new NextRequest("http://localhost/api/vendors/me", {
      method: "PATCH",
      headers: { cookie: "vendor_session=vendor_session_001", "content-type": "application/json" },
      body: JSON.stringify({ name: "   " }),
    });
    const response = await PATCH(request);
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "VALIDATION_ERROR" } });
  });
});
