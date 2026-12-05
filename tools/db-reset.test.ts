import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { dbMarkerFile } from "../backend/shared/db";
import { projectMarkerFile, resetDatabase } from "./db-reset.mjs";

const base = mkdtempSync(join(tmpdir(), "db-reset-"));
const projectDir = join(base, "pglite");
const otherDir = join(base, "別的專案的資料庫");

beforeAll(async () => {
  await createPgliteDir(projectDir);
  await createPgliteDir(otherDir);
}, 60_000);
afterAll(() => rmSync(base, { recursive: true, force: true }));

async function createPgliteDir(dir: string): Promise<void> {
  const db = new PGlite({ dataDir: dir });
  try {
    await db.waitReady;
  } finally {
    await db.close();
  }
  expect(existsSync(join(dir, "PG_VERSION"))).toBe(true);
}

describe("resetDatabase", () => {
  it("標記檔名與 backend/shared/db 的 dbMarkerFile 相同", () => {
    expect(projectMarkerFile).toBe(dbMarkerFile);
  });

  it("資料夾不存在時回傳 missing，不出錯", () => {
    expect(resetDatabase(join(base, "不存在"))).toBe("missing");
  });

  it("有 PG_VERSION 也有專案標記的資料夾會整個刪掉", () => {
    writeFileSync(join(projectDir, projectMarkerFile), "本專案的資料庫\n");

    expect(resetDatabase(projectDir)).toBe("removed");
    expect(existsSync(projectDir)).toBe(false);
  });

  it("別的 PGlite 資料庫（沒有專案標記）不刪", () => {
    expect(resetDatabase(otherDir)).toBe("refused");
    expect(existsSync(otherDir)).toBe(true);
    expect(existsSync(join(otherDir, "PG_VERSION"))).toBe(true);
  });

  it("沒有 PG_VERSION 的資料夾不刪", () => {
    const dir = join(base, "別的資料夾");
    mkdirSync(dir);
    writeFileSync(join(dir, "重要.txt"), "不要刪");
    writeFileSync(join(dir, projectMarkerFile), "只有標記沒有 PG_VERSION");

    expect(resetDatabase(dir)).toBe("refused");
    expect(existsSync(join(dir, "重要.txt"))).toBe(true);
  });
});
