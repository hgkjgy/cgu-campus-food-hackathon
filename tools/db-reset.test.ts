import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { dbMarkerFile } from "../backend/shared/db";
import { verifyPassword } from "../backend/shared/password";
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

const cli = fileURLToPath(new URL("./db-reset.mjs", import.meta.url));
const tsx = fileURLToPath(import.meta.resolve("tsx/cli"));

function runReset(cwd: string, overrides: Partial<NodeJS.ProcessEnv> = {}) {
  const env: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: "development" };
  for (const key of ["SEED_ACCOUNT_PASSWORD", "DATABASE_URL", "__NEXT_PROCESSED_ENV"]) {
    delete env[key];
  }
  const result = spawnSync(process.execPath, [tsx, cli], {
    cwd, env: { ...env, ...overrides }, encoding: "utf8", timeout: 60_000,
  });
  if (result.error) throw result.error;
  return { status: result.status, output: result.stdout + result.stderr };
}

async function checkSeed(dbDir: string, password: string) {
  expect(existsSync(join(dbDir, dbMarkerFile))).toBe(true);
  const db = new PGlite(dbDir);
  try {
    const { rows } = await db.query<{ password_hash: string }>(
      "SELECT password_hash FROM users JOIN user_credentials ON user_id = id WHERE id = 'admin_001' AND role = 'admin'",
    );
    expect(await verifyPassword(password, rows[0]?.password_hash ?? "")).toBe(true);
    const applications = await db.query(`
      SELECT a.status FROM applications a
      WHERE a.id = 'application_008' AND NOT EXISTS (
        SELECT 1 FROM events e
        WHERE (e.location_id, e.service_date, e.slot) = (a.location_id, a.service_date, a.slot)
      )
    `);
    expect(applications.rows).toEqual([{ status: "pending" }]);
  } finally {
    await db.close();
  }
}

describe("db:reset 指令", () => {
  it("未設定時產生一次開發用密碼，指令結束即可讀取種子資料，重置沿用原密碼", async () => {
    const cwd = mkdtempSync(join(base, "generated-"));
    const localFile = join(cwd, ".env.development.local");
    writeFileSync(join(cwd, ".env"), "SEED_ACCOUNT_PASSWORD=\n");
    writeFileSync(localFile, "KEEP_THIS=value");
    const first = runReset(cwd);
    expect(first.status, first.output).toBe(0);
    const contents = readFileSync(localFile, "utf8");
    const { SEED_ACCOUNT_PASSWORD: password, KEEP_THIS: preserved } = parseEnv(contents);
    expect(preserved).toBe("value");
    if (!password) throw new Error("沒有產生本機密碼");
    expect(password.length).toBeGreaterThanOrEqual(32);
    expect(parseEnv(contents).LOCAL_SCHOOL_DEMO_PASSWORD === password).toBe(true);
    expect(first.output).toContain(".env.development.local");
    expect(first.output.includes(password)).toBe(false);
    const dbDir = join(cwd, "work", "pglite");
    await checkSeed(dbDir, password);
    writeFileSync(join(dbDir, "reset-test.marker"), "");
    const again = runReset(cwd);
    expect(again.status, again.output).toBe(0);
    expect(readFileSync(localFile, "utf8") === contents).toBe(true);
    expect(existsSync(join(dbDir, "reset-test.marker"))).toBe(false);
    await checkSeed(dbDir, password);
  }, 120_000);

  it("沿用 Next 的 .env.local 與 shell 優先順序，也使用同一份 DATABASE_URL", async () => {
    const cwd = mkdtempSync(join(base, "overrides-"));
    const localPass = "local-set-for-reset-test";
    const external = "shell-set-for-reset-test";
    writeFileSync(join(cwd, ".env"), "DATABASE_URL=wrong-dir\nSEED_ACCOUNT_PASSWORD=base-set-for-test\n");
    writeFileSync(join(cwd, ".env.local"), `DATABASE_URL=local-db\nSEED_ACCOUNT_PASSWORD=${localPass}\n`);
    const local = runReset(cwd);
    expect(local.status, local.output).toBe(0);
    expect(local.output).toContain(".env.local");
    await checkSeed(join(cwd, "local-db"), localPass);
    const shell = runReset(cwd, { DATABASE_URL: "shell-db", SEED_ACCOUNT_PASSWORD: external });
    expect(shell.status, shell.output).toBe(0);
    expect(shell.output).toContain("shell");
    expect(shell.output.includes(external)).toBe(false);
    await checkSeed(join(cwd, "shell-db"), external);
    expect(existsSync(join(cwd, "wrong-dir"))).toBe(false);
    expect(existsSync(join(cwd, ".env.development.local"))).toBe(false);
  }, 120_000);

  it("正式環境缺密碼、既有設定過短或目標資料夾錯誤時不刪資料、不產生密碼", () => {
    const cwd = mkdtempSync(join(base, "refusal-"));
    const markedDir = join(cwd, "db");
    mkdirSync(markedDir);
    writeFileSync(join(markedDir, "PG_VERSION"), "17");
    writeFileSync(join(markedDir, dbMarkerFile), "fixture");
    for (const env of [{ NODE_ENV: "production" }, { SEED_ACCOUNT_PASSWORD: "short" }, { SEED_ACCOUNT_PASSWORD: "" }] as const) {
      const refusal = runReset(cwd, { DATABASE_URL: markedDir, ...env });
      expect(refusal.status).toBe(1);
      expect(refusal.output).toContain("SEED_ACCOUNT_PASSWORD");
      expect(existsSync(join(markedDir, "PG_VERSION"))).toBe(true);
    }
    const refusedPath = runReset(cwd, { DATABASE_URL: cwd });
    expect(refusedPath.status).toBe(1);
    expect(refusedPath.output).toContain("資料庫標記");
    expect(existsSync(join(cwd, ".env.development.local"))).toBe(false);
  }, 60_000);
});
