import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, describe, expect, it } from "vitest";
import { dbMarkerFile } from "../backend/shared/db";
import { projectMarkerFile, resetDatabase } from "./db-reset.mjs";

// Windows 上的檔案型 PGlite 初始化可能超過 Vitest 預設的五秒。
const databaseTestTimeout = 30_000;
const base = mkdtempSync(join(tmpdir(), "db-reset-"));
afterAll(() => rmSync(base, { recursive: true, force: true }));

async function createPgliteDir(name: string): Promise<string> {
  const dir = join(base, name);
  const db = new PGlite({ dataDir: dir });
  await db.waitReady;
  await db.close();
  expect(existsSync(join(dir, "PG_VERSION"))).toBe(true);
  return dir;
}

describe("resetDatabase", () => {
  it("標記檔名與 backend/shared/db 的 dbMarkerFile 相同", () => {
    expect(projectMarkerFile).toBe(dbMarkerFile);
  });

  it("資料夾不存在時回傳 missing，不出錯", () => {
    expect(resetDatabase(join(base, "不存在"))).toBe("missing");
  });

  it("有 PG_VERSION 也有專案標記的資料夾會整個刪掉", async () => {
    const dir = await createPgliteDir("pglite");
    writeFileSync(join(dir, projectMarkerFile), "本專案的資料庫\n");

    expect(resetDatabase(dir)).toBe("removed");
    expect(existsSync(dir)).toBe(false);
  }, databaseTestTimeout);

  it("別的 PGlite 資料庫（沒有專案標記）不刪", async () => {
    const dir = await createPgliteDir("別的專案的資料庫");

    expect(resetDatabase(dir)).toBe("refused");
    expect(existsSync(dir)).toBe(true);
    expect(existsSync(join(dir, "PG_VERSION"))).toBe(true);
  }, databaseTestTimeout);

  it("沒有 PG_VERSION 的資料夾不刪", () => {
    const dir = join(base, "別的資料夾");
    mkdirSync(dir);
    writeFileSync(join(dir, "重要.txt"), "不要刪");
    writeFileSync(join(dir, projectMarkerFile), "只有標記沒有 PG_VERSION");

    expect(resetDatabase(dir)).toBe("refused");
    expect(existsSync(join(dir, "重要.txt"))).toBe(true);
  });
});
