import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createDishProposal, getDishProposalPhoto, listDishProposals, readDishPhoto, setDishProposalSupport } from "../features/dish-proposals/service";
import type { Db } from "../shared/db";
import { createTestDb } from "../shared/db/testing";

const author = "student_001";
const reader = "student_002";
const lunchbox = "category_001";

vi.setConfig({ hookTimeout: 30_000 });

describe("dish proposals", () => {
  let db: Db;

  beforeAll(async () => {
    db = await createTestDb({ seed: true });
  });

  afterAll(async () => {
    await db?.close();
  });

  it("lists newest proposals first and persists separate support per student", async () => {
    const first = await createDishProposal(db, author, { category_id: lunchbox, name: "雞排飯" }, null);
    const latest = await createDishProposal(db, reader, { category_id: lunchbox, name: "香菇飯" }, null);

    await expect(listDishProposals(db, reader)).resolves.toMatchObject([
      { ...latest, category_id: lunchbox, name: "香菇飯", support_count: 1, has_supported: true },
      { ...first, category_id: lunchbox, name: "雞排飯", support_count: 1, has_supported: false },
    ]);

    await Promise.all([
      setDishProposalSupport(db, reader, first.id, true),
      setDishProposalSupport(db, reader, first.id, true),
    ]);
    expect((await listDishProposals(db, author)).find(dish => dish.id === first.id)).toMatchObject({
      support_count: 2, has_supported: true,
    });

    await setDishProposalSupport(db, reader, first.id, false);
    await expect(listDishProposals(db, reader)).resolves.toContainEqual(expect.objectContaining({
      ...first, support_count: 1, has_supported: false,
    }));
  });

  it("rejects equivalent names, unknown categories and unknown proposals", async () => {
    await createDishProposal(db, author, { category_id: lunchbox, name: "A 套餐" }, null);
    await expect(createDishProposal(db, reader, { category_id: lunchbox, name: "ａ套餐" }, null))
      .rejects.toMatchObject({ status: 409, code: "DISH_PROPOSAL_EXISTS" });
    await expect(createDishProposal(db, author, { category_id: "unknown", name: "蔬菜飯" }, null))
      .rejects.toMatchObject({ status: 404, code: "CATEGORY_NOT_FOUND" });
    await expect(setDishProposalSupport(db, author, "unknown", true))
      .rejects.toMatchObject({ status: 404, code: "DISH_PROPOSAL_NOT_FOUND" });
  });

  it("validates image type and returns the photo separately from the list", async () => {
    const contents = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+mP1sAAAAASUVORK5CYII=", "base64");
    const photo = await readDishPhoto(new File([contents], "sample.png", { type: "image/png" }));
    const item = await createDishProposal(db, author, { category_id: lunchbox, name: "餐點照片" }, photo);
    const listed = (await listDishProposals(db, reader)).find(dish => dish.id === item.id);
    expect(listed?.photo_url).toBe(`/api/dish-proposals/${item.id}/photo`);
    expect(listed).not.toHaveProperty("photo_data");
    await expect(getDishProposalPhoto(db, item.id)).resolves.toEqual(photo);
    await expect(readDishPhoto(new File(["text"], "fake.png", { type: "image/png" })))
      .rejects.toMatchObject({ status: 400, code: "INVALID_DISH_PHOTO" });
  });
});
