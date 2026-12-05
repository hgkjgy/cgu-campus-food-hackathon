import { existsSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

// 刪除本機資料庫資料夾，下次啟動服務時會自動重新匯入範例資料。
// 只刪同時有 PG_VERSION（PGlite 資料夾的標記）與專案標記檔的資料夾，
// 避免 DATABASE_URL 設錯時刪到別的東西或別的專案的資料庫。
const marker = "PG_VERSION";
// 要與 backend/shared/db 的 dbMarkerFile 相同（.mjs 不能匯入 TypeScript，由測試比對）
export const projectMarkerFile = "campusbus-db.marker";

// 回傳 "missing"（資料夾不存在）、"removed"（已刪除）或 "refused"（不是本專案建立的資料庫，沒有刪）
export function resetDatabase(dir) {
  if (!existsSync(dir)) return "missing";
  if (!existsSync(join(dir, marker)) || !existsSync(join(dir, projectMarkerFile))) return "refused";
  rmSync(dir, { recursive: true, force: true });
  return "removed";
}

function write(text) {
  process.stdout.write(`${text}\n`);
}

// 資料夾解析方式與 backend/shared/db/client.ts 相同
function main() {
  const dir = process.env.DATABASE_URL || join(process.cwd(), "work", "pglite");
  const result = resetDatabase(dir);
  if (result === "refused") {
    write(`沒有刪除：${dir} 不是本專案建立的資料庫資料夾（沒有 ${marker} 或 ${projectMarkerFile}）。請確認 DATABASE_URL。`);
    return 1;
  }
  if (result === "missing") {
    write(`資料庫資料夾不存在，不需要重置：${dir}`);
  } else {
    write(`已刪除資料庫資料夾：${dir}`);
  }
  write("重置前請先停掉服務；下次啟動會自動匯入範例資料。");
  return 0;
}

// 被測試匯入時不執行主流程
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
