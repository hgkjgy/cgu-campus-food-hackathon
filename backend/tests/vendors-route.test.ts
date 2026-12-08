import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET, PATCH } from "../../app/api/vendors/me/route";
import { getDb, globalDbKey, type Db } from "../shared/db/client";

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const databaseCache = globalThis as typeof globalThis & { [globalDbKey]?: Promise<Db> };
let tempRoot: string;

async function closeDatabase() {
  const cached = databaseCache[globalDbKey];
  delete databaseCache[globalDbKey];
  if (cached) await (await cached).close();
}

beforeAll(async () => {
  tempRoot = await mkdtemp(join(tmpdir(), "campusbus-vendor-profile-"));
  vi.stubEnv("DATABASE_URL", join(tempRoot, "pglite"));
});

afterAll(async () => {
  try {
    await closeDatabase();
  } finally {
    vi.unstubAllEnvs();
    await rm(tempRoot, { recursive: true, force: true, maxRetries: 5 });
  }
});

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

  it("rejects a student trying to change a vendor name", async () => {
    const response = await PATCH(new NextRequest("http://localhost/api/vendors/me", {
      method: "PATCH",
      headers: { cookie: "vendor_session=student_session_001", "content-type": "application/json" },
      body: JSON.stringify({ name: "變更名稱" }),
    }));
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "FORBIDDEN" } });
  });

  it("persists a rename in PGlite and returns each vendor's own name after reopening", async () => {
    const url = "http://localhost/api/vendors/me";
    const vendorA = { cookie: "vendor_session=vendor_session_001" };
    const vendorB = { cookie: "vendor_session=vendor_session_002" };
    const response = await PATCH(new NextRequest(url, {
      method: "PATCH",
      headers: { ...vendorA, "content-type": "application/json" },
      body: JSON.stringify({ name: "  甲的 D' Café 餐車  " }),
    }));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ data: { id: "vendor_001", name: "甲的 D' Café 餐車" } });

    await closeDatabase();
    const db = await getDb();
    const { rows } = await db.query("SELECT id, name FROM vendors ORDER BY id");
    expect(rows).toEqual([
      { id: "vendor_001", name: "甲的 D' Café 餐車" },
      { id: "vendor_002", name: "測試餐車乙" },
      { id: "vendor_003", name: "羅勒義麵號" },
      { id: "vendor_004", name: "炭火街角" },
      { id: "vendor_005", name: "小田園蔬食車" },
    ]);

    const ownProfile = await GET(new NextRequest(url, { headers: vendorA }));
    const otherProfile = await GET(new NextRequest(url, { headers: vendorB }));
    expect(ownProfile.status).toBe(200);
    expect(otherProfile.status).toBe(200);
    await expect(ownProfile.json()).resolves.toEqual({ data: { id: "vendor_001", name: "甲的 D' Café 餐車" } });
    await expect(otherProfile.json()).resolves.toEqual({ data: { id: "vendor_002", name: "測試餐車乙" } });
  });
});
