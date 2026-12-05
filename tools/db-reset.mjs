import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import nextEnv from "@next/env";

// 只刪同時有 PG_VERSION（PGlite 資料夾的標記）與專案標記檔的資料夾，
// 避免 DATABASE_URL 設錯時刪到別的東西或別的專案的資料庫。
const marker = "PG_VERSION";
// 要與 backend/shared/db 的 dbMarkerFile 相同，由測試比對。
export const projectMarkerFile = "campusbus-db.marker";

function isProjectDatabase(dir) {
  return existsSync(join(dir, marker)) && existsSync(join(dir, projectMarkerFile));
}

// 回傳 "missing"（資料夾不存在）、"removed"（已刪除）或 "refused"（不是本專案建立的資料庫，沒有刪）
export function resetDatabase(dir) {
  if (!existsSync(dir)) return "missing";
  if (!isProjectDatabase(dir)) return "refused";
  rmSync(dir, { recursive: true, force: true });
  return "removed";
}

function write(text) {
  process.stdout.write(`${text}\n`);
}

// 資料夾解析方式與 backend/shared/db/client.ts 相同
async function main() {
  const cwd = process.cwd();
  const externalPassword = process.env.SEED_ACCOUNT_PASSWORD;
  const { loadedEnvFiles } = nextEnv.loadEnvConfig(cwd, !process.env.NODE_ENV || process.env.NODE_ENV === "development");
  const dir = process.env.DATABASE_URL || join(cwd, "work", "pglite");
  if (dir.includes("://")) throw new Error("DATABASE_URL 請填寫本機 PGlite 資料夾路徑。");
  if (existsSync(dir) && !isProjectDatabase(dir)) {
    throw new Error(`沒有刪除：${dir} 缺少本專案的資料庫標記。請確認 DATABASE_URL。`);
  }
  const password = process.env.SEED_ACCOUNT_PASSWORD;
  const development = !process.env.NODE_ENV || process.env.NODE_ENV === "development";
  let source = externalPassword === undefined
    ? loadedEnvFiles.find(file => Object.hasOwn(file.env, "SEED_ACCOUNT_PASSWORD"))?.path
    : "shell 環境變數";
  if (!password && development && externalPassword === undefined) {
    source = ".env.development.local";
    const generated = randomBytes(24).toString("base64url");
    appendFileSync(join(cwd, source), `\nSEED_ACCOUNT_PASSWORD=${generated}\nLOCAL_SCHOOL_DEMO_PASSWORD=${generated}\n`, { mode: 0o600 });
    process.env.SEED_ACCOUNT_PASSWORD = generated;
  } else if (!password || password.length < 12) {
    throw new Error("請將 SEED_ACCOUNT_PASSWORD 設為至少 12 個字元。本機開發要自動產生密碼時，請移除 shell 中的空值設定。");
  }
  const { getDb } = await import("../backend/shared/db/client.ts");
  if (resetDatabase(dir) === "refused") throw new Error("資料庫標記已變更，已停止重置。");
  const db = await getDb();
  await db.close();
  write(`範例資料已匯入。校方帳號為 admin_001，密碼請查看 ${source} 的 SEED_ACCOUNT_PASSWORD。`);
}

// 被測試匯入時不執行主流程
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main();
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
