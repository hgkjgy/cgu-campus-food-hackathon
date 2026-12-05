import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createTestDb, getDb, type Db } from "../shared/db";
import { POST } from "../../app/api/menu-imports/route";
import { GET } from "../../app/api/menu-imports/[id]/route";

vi.mock("../shared/db", async (importOriginal) => ({
  ...await importOriginal<typeof import("../shared/db")>(),
  getDb: vi.fn(),
}));

const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC";
const webp = "UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAUAmJaQAA3AA/vz0AAA=";
const endpoint = "http://localhost/api/menu-imports";
const owner = "vendor_session_001";
const student = "student_session_001";
const image = () => new File([Buffer.from(png, "base64")], "menu.png", { type: "image/png" });
const clearItem = { name: "招牌餐盒", unit_price: 83, warnings: [] };
const ambiguousItem = { name: "冰茶", unit_price: null, warnings: ["價格不清楚，請確認。"] };

function headers(session?: string) {
  return session ? { cookie: `vendor_session=${session}` } : undefined;
}

function upload(files: File[], session: string | null = owner) {
  const form = new FormData();
  for (const file of files) form.append("image", file);
  return POST(new NextRequest(endpoint, { method: "POST", headers: headers(session ?? undefined), body: form }));
}

function read(id: string, session?: string) {
  return GET(new NextRequest(`${endpoint}/${id}`, { headers: headers(session) }), {
    params: Promise.resolve({ id }),
  });
}

function completion(content: string) {
  return Response.json({ choices: [{ message: { role: "assistant", content }, finish_reason: "stop" }] });
}

async function counts(db: Db) {
  const result = await db.query<{ imports: number; items: number }>(
    "SELECT (SELECT count(*)::int FROM menu_imports) AS imports, (SELECT count(*)::int FROM menu_items) AS items",
  );
  return result.rows[0];
}

describe("POST/GET /api/menu-imports", () => {
  let db: Db;
  let before: Awaited<ReturnType<typeof counts>>;
  const air = vi.fn<typeof fetch>();

  beforeAll(async () => {
    db = await createTestDb({ seed: true });
    vi.mocked(getDb).mockResolvedValue(db);
  }, 30_000);

  beforeEach(async () => {
    before = await counts(db);
    air.mockReset();
    air.mockImplementation(async () => completion(JSON.stringify({ items: [clearItem, ambiguousItem] })));
    vi.stubGlobal("fetch", air);
    vi.stubEnv("AIR_API_KEY", "test-air-key");
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    expect((await counts(db))?.items).toBe(before?.items);
  });

  afterAll(async () => {
    await db?.close();
  });

  it("persists the recognized prices and returns the same draft on a separate GET", async () => {
    const response = await upload([image()]);
    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body).toEqual({
      data: { id: expect.any(String), status: "draft", draft_items: [clearItem, ambiguousItem], published_item_ids: [] },
    });
    const stored = await db.query(
      "SELECT vendor_id, status, draft_items, published_item_ids FROM menu_imports WHERE id = $1",
      [body.data.id],
    );
    expect(stored.rows).toEqual([{
      vendor_id: "vendor_001",
      status: "draft",
      draft_items: [clearItem, ambiguousItem],
      published_item_ids: [],
    }]);
    const own = await read(body.data.id, owner);
    expect(own.status).toBe(200);
    await expect(own.json()).resolves.toEqual(body);
  });

  it("uses the actual image type in the Mercury request and leaves an unclear price empty", async () => {
    air.mockResolvedValueOnce(completion('{"items":[{"name":"冰茶","unit_price":null,"warnings":[]}]}'));
    const response = await upload([new File([Buffer.from(webp, "base64")], "menu.png", { type: "image/png" })]);
    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({
      data: { draft_items: [{ name: "冰茶", unit_price: null, warnings: [expect.stringMatching(/價格/)] }] },
    });
    const [url, init] = air.mock.calls[0] ?? [];
    expect(url).toBe("https://air.cgu.edu.tw/mercuryapi/v1/chat/completions");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer test-air-key");
    const payload = JSON.parse(String(init?.body));
    expect(payload.model).toBe("gemma-4-26b-a4b-it");
    expect(payload.messages).toEqual(expect.arrayContaining([expect.objectContaining({
      role: "user",
      content: expect.arrayContaining([{ type: "image_url", image_url: { url: `data:image/webp;base64,${webp}` } }]),
    })]));
    expect(payload).not.toHaveProperty("tools");
  });

  it.each([
    [undefined, 401, "UNAUTHENTICATED"],
    ["vendor_session_002", 403, "FORBIDDEN"],
    [student, 403, "FORBIDDEN"],
  ])("rejects draft reads for session %s", async (session, status, code) => {
    const response = await read("menu_import_001", session);
    expect(response.status).toBe(status);
    await expect(response.json()).resolves.toMatchObject({ error: { code } });
  });

  it("returns 404 for a missing draft and allows the owner to read a published record", async () => {
    expect((await read("missing", owner)).status).toBe(404);
    const published = await read("menu_import_002", "vendor_session_002");
    expect(published.status).toBe(200);
    await expect(published.json()).resolves.toMatchObject({
      data: { status: "published", published_item_ids: ["item_003", "item_004"] },
    });
  });

  it.each([
    [null, 401],
    [student, 403],
  ])("rejects uploads for session %s before sending the image to AIR", async (session, status) => {
    expect((await upload([image()], session)).status).toBe(status);
    expect(air).not.toHaveBeenCalled();
    expect(await counts(db)).toEqual(before);
  });

  it.each([
    ["missing", () => [], 400],
    ["multiple", () => [image(), image()], 400],
    ["oversized", () => [new File([new Uint8Array(5_242_881)], "large.png", { type: "image/png" })], 413],
    ["non-image with a PNG filename and MIME", () => [new File(["fake"], "menu.png", { type: "image/png" })], 415],
  ] as const)("rejects a %s upload before recognition", async (_label, files, status) => {
    expect((await upload(files())).status).toBe(status);
    expect(air).not.toHaveBeenCalled();
    expect(await counts(db)).toEqual(before);
  });

  it.each([
    ["empty items", () => completion('{"items":[]}'), 400, "NO_MENU_ITEMS"],
    ["invalid JSON", () => completion("辨識失敗"), 502, "MENU_RECOGNITION_FAILED"],
    ["invalid item price", () => completion('{"items":[{"name":"冰茶","unit_price":"80","warnings":[]}]}'), 502, "MENU_RECOGNITION_FAILED"],
    ["upstream HTTP rejection", () => new Response(null, { status: 503 }), 502, "MENU_RECOGNITION_FAILED"],
    ["upstream timeout", () => { throw new DOMException("timed out", "TimeoutError"); }, 502, "MENU_RECOGNITION_FAILED"],
  ] as const)("does not persist a draft on %s", async (_label, result, status, code) => {
    air.mockImplementationOnce(async () => result());
    const response = await upload([image()]);
    expect(response.status).toBe(status);
    await expect(response.json()).resolves.toMatchObject({ error: { code } });
    expect(await counts(db)).toEqual(before);
  });
});
