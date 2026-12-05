import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../app/api/menu-imports/[id]/route";
import { POST } from "../../app/api/menu-imports/[id]/publish/route";
import type { MenuImport, MenuItem } from "../../contract";
import { createTestDb, getDb, type Db } from "../shared/db";

vi.mock("../shared/db", async (importOriginal) => ({
  ...await importOriginal<typeof import("../shared/db")>(),
  getDb: vi.fn(),
}));

const endpoint = "http://localhost/api/menu-imports";
const ownerSession = "vendor_session_001";
const originalItems = [
  { name: "冰茶", unit_price: null, warnings: ["價格不清楚，請確認。"] },
  { name: "甜點", unit_price: 70, warnings: [] },
];
const confirmedItems = [
  { name: "無糖冰茶", unit_price: 45 },
  { name: "手工三明治", unit_price: 95 },
];
const confirmedDraft = [
  { name: "無糖冰茶", unit_price: 45, warnings: [] },
  { name: "手工三明治", unit_price: 95, warnings: [] },
];

describe("POST /api/menu-imports/{id}/publish", () => {
  let db: Db;
  let draftId: string;
  let initialMenu: MenuItem[];

  function publish(id: string, body: string, session: string | null = ownerSession, origin?: string) {
    const headers = new Headers({ "content-type": "application/json" });
    if (session) headers.set("cookie", `vendor_session=${session}`);
    if (origin) headers.set("origin", origin);
    return POST(new NextRequest(`${endpoint}/${id}/publish`, { method: "POST", headers, body }), {
      params: Promise.resolve({ id }),
    });
  }

  function confirm(session: string | null = ownerSession) {
    return publish(draftId, JSON.stringify({ items: confirmedItems }), session);
  }

  async function menuItems() {
    const { rows } = await db.query<MenuItem>("SELECT id, vendor_id, name, unit_price FROM menu_items ORDER BY id");
    return rows;
  }

  async function storedDraft() {
    const { rows } = await db.query<Pick<MenuImport, "status" | "draft_items" | "published_item_ids">>(
      "SELECT status, draft_items, published_item_ids FROM menu_imports WHERE id = $1",
      [draftId],
    );
    return rows[0];
  }

  async function expectUnchanged() {
    expect(await menuItems()).toEqual(initialMenu);
    expect(await storedDraft()).toEqual({
      status: "draft",
      draft_items: originalItems,
      published_item_ids: [],
    });
  }

  beforeAll(async () => {
    db = await createTestDb({ seed: true });
    vi.mocked(getDb).mockResolvedValue(db);
  }, 30_000);

  beforeEach(async () => {
    draftId = `menu_import_${randomUUID()}`;
    await db.query(
      `INSERT INTO menu_imports (id, vendor_id, status, draft_items, published_item_ids, created_at)
       VALUES ($1, 'vendor_001', 'draft', $2::text::jsonb, '[]'::jsonb, CURRENT_TIMESTAMP)`,
      [draftId, JSON.stringify(originalItems)],
    );
    initialMenu = await menuItems();
  });

  afterAll(async () => {
    await db?.close();
  });

  it("publishes only the edited and added rows, and saves the same result for later reads", async () => {
    const response = await confirm();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({
      data: {
        id: draftId,
        status: "published",
        draft_items: confirmedDraft,
        published_item_ids: [expect.any(String), expect.any(String)],
      },
    });

    const [teaId, sandwichId] = body.data.published_item_ids;
    expect(teaId).not.toBe(sandwichId);
    const expectedMenu = [
      { id: teaId, vendor_id: "vendor_001", name: "無糖冰茶", unit_price: 45 },
      { id: sandwichId, vendor_id: "vendor_001", name: "手工三明治", unit_price: 95 },
    ];
    const actualMenu = await menuItems();
    expect(actualMenu).toHaveLength(initialMenu.length + 2);
    expect(actualMenu).toEqual(expect.arrayContaining([...initialMenu, ...expectedMenu]));
    expect(await storedDraft()).toEqual({
      status: "published",
      draft_items: confirmedDraft,
      published_item_ids: [teaId, sandwichId],
    });

    const read = await GET(new NextRequest(`${endpoint}/${draftId}`, {
      headers: { cookie: `vendor_session=${ownerSession}` },
    }), { params: Promise.resolve({ id: draftId }) });
    expect(read.status).toBe(200);
    await expect(read.json()).resolves.toEqual(body);
  });

  it.each([
    ["another vendor", "vendor_session_002", 403, "FORBIDDEN"],
    ["student", "student_session_001", 403, "FORBIDDEN"],
    ["anonymous caller", null, 401, "UNAUTHENTICATED"],
  ] as const)("rejects a publication request from %s", async (_label, session, status, code) => {
    const response = await confirm(session);
    expect(response.status).toBe(status);
    await expect(response.json()).resolves.toMatchObject({ error: { code } });
    await expectUnchanged();
  });

  it("returns 404 when the draft does not exist", async () => {
    const response = await publish("missing_menu_import", JSON.stringify({ items: confirmedItems }));
    expect(response.status).toBe(404);
    await expectUnchanged();
  });

  it("rejects a cross-origin confirmation from the owner", async () => {
    const response = await publish(draftId, JSON.stringify({ items: confirmedItems }), ownerSession, "https://other.example");
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "CSRF_REJECTED" } });
    await expectUnchanged();
  });

  it("returns the shared HTTP error for malformed JSON", async () => {
    const response = await publish(draftId, '{"items":');
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "INVALID_JSON" } });
    await expectUnchanged();
  });

  it.each([
    ["missing items", "{}"],
    ["empty items", '{"items":[]}'],
    ["blank name", '{"items":[{"name":"  ","unit_price":45}]}'],
    ["zero price", '{"items":[{"name":"冰茶","unit_price":0}]}'],
    ["negative price", '{"items":[{"name":"冰茶","unit_price":-1}]}'],
    ["decimal price", '{"items":[{"name":"冰茶","unit_price":45.5}]}'],
    ["price above the database integer range", '{"items":[{"name":"冰茶","unit_price":2147483648}]}'],
    ["string price", '{"items":[{"name":"冰茶","unit_price":"45"}]}'],
    ["unresolved price", '{"items":[{"name":"冰茶","unit_price":null}]}'],
  ] as const)("rejects %s without persisting changes", async (_label, body) => {
    const response = await publish(draftId, body);
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "VALIDATION_ERROR" } });
    await expectUnchanged();
  });

  it("rejects a second confirmation of an already published draft", async () => {
    expect((await confirm()).status).toBe(200);
    const publishedMenu = await menuItems();
    const publishedDraft = await storedDraft();
    const response = await confirm();
    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "MENU_IMPORT_ALREADY_PUBLISHED" } });
    expect(await menuItems()).toEqual(publishedMenu);
    expect(await storedDraft()).toEqual(publishedDraft);
  });

  it("allows only one of two concurrent confirmations to publish the draft", async () => {
    const [first, second] = await Promise.all([confirm(), confirm()]);
    const [success, conflict] = first.status === 200 ? [first, second] : [second, first];
    expect(success.status).toBe(200);
    expect(conflict.status).toBe(409);
    await expect(conflict.json()).resolves.toMatchObject({ error: { code: "MENU_IMPORT_ALREADY_PUBLISHED" } });
    const { data } = await success.json();
    expect(await menuItems()).toHaveLength(initialMenu.length + 2);
    expect(await storedDraft()).toEqual({
      status: "published",
      draft_items: confirmedDraft,
      published_item_ids: data.published_item_ids,
    });
  });

  it("rolls back inserted items when updating the draft to published fails", async () => {
    // A sequence records attempted inserts even when the transaction rolls back.
    await db.exec(`
      CREATE SEQUENCE publish_insert_attempts;
      CREATE FUNCTION count_publish_insert() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        PERFORM nextval('publish_insert_attempts');
        RETURN NEW;
      END;
      $$;
      CREATE TRIGGER count_publish_insert AFTER INSERT ON menu_items
      FOR EACH ROW EXECUTE FUNCTION count_publish_insert();
      ALTER TABLE menu_imports ADD CONSTRAINT fail_publish_update CHECK (status <> 'published') NOT VALID;
    `);

    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = await confirm();
      expect(response.status).toBe(500);
      await expect(response.json()).resolves.toMatchObject({ error: { code: "INTERNAL_ERROR" } });
      const { rows } = await db.query("SELECT last_value::int AS count, is_called FROM publish_insert_attempts");
      expect(rows).toEqual([{ count: 2, is_called: true }]);
      await expectUnchanged();
    } finally {
      log.mockRestore();
      await db.exec(`
        ALTER TABLE menu_imports DROP CONSTRAINT fail_publish_update;
        DROP TRIGGER count_publish_insert ON menu_items;
        DROP FUNCTION count_publish_insert();
        DROP SEQUENCE publish_insert_attempts;
      `);
    }
  });
});
