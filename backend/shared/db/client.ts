import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PGlite, types, type PGliteOptions } from "@electric-sql/pglite";
import { demoDataSchema } from "../../../contract";
import demoDataJson from "../../../data/demo-data.json";
import { ensureSeedCredentials } from "./credentials";
import { schemaSql } from "./schema";
import { seedDemoData } from "./seed";

export type Db = PGlite;

const uniqueViolationCode = "23505";

// getDb 新建資料庫時寫在資料夾裡的標記檔，讓其他工具確認這是本專案的資料庫
export const dbMarkerFile = "campusbus-db.marker";

// 工作階段時區設成 Asia/Taipei 後，timestamptz 的文字形如 2026-12-05 11:05:00+08
const timestamptzText = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}(?:\.\d+)?)([+-]\d{2})(?::?(\d{2}))?$/;

function toIsoTimestamp(text: string): string {
  const match = timestamptzText.exec(text);
  if (!match) throw new Error(`無法解析 timestamptz：${text}`);
  const [, day, time, hours, minutes] = match;
  return `${day}T${time}${hours}:${minutes ?? "00"}`;
}

// date 讀成 YYYY-MM-DD 字串、timestamptz 讀成帶時區的 ISO 8601，與 contract/entities.ts 一致
const parsers = {
  [types.DATE]: (text: string) => text,
  [types.TIMESTAMPTZ]: toIsoTimestamp,
};

// 失敗路徑上關閉實例：close 自己失敗時忽略，讓呼叫端拿到的仍是原本的錯誤
async function closeQuietly(db: Db): Promise<void> {
  try {
    await db.close();
  } catch {
    // 原本的錯誤比關閉失敗重要
  }
}

// PGlite 預設用 new URL("./pglite.wasm", import.meta.url) 讀自己的 wasm 與資料檔；
// Turbopack 打包 RSC 時這個 URL 不是 Node 認得的 URL 物件，fs.readFile 會丟 ERR_INVALID_ARG_TYPE。
// 改由這裡用檔案路徑讀進來交給 PGlite，並快取編譯結果；找不到檔案時退回 PGlite 預設行為。
type PgliteAssets = Pick<PGliteOptions, "fsBundle" | "pgliteWasmModule" | "initdbWasmModule">;
const globalAssetsKey = "__campusbusPgliteAssets";
type GlobalWithAssets = typeof globalThis & { [globalAssetsKey]?: Promise<PgliteAssets> };

async function readPgliteAssets(): Promise<PgliteAssets> {
  const dist = join(process.cwd(), "node_modules", "@electric-sql", "pglite", "dist");
  const files = [join(dist, "pglite.wasm"), join(dist, "initdb.wasm"), join(dist, "pglite.data")] as const;
  if (!files.every((file) => existsSync(file))) return {};
  const [pgliteWasm, initdbWasm, data] = await Promise.all([readFile(files[0]), readFile(files[1]), readFile(files[2])]);
  const [pgliteWasmModule, initdbWasmModule] = await Promise.all([
    WebAssembly.compile(pgliteWasm),
    WebAssembly.compile(initdbWasm),
  ]);
  return { pgliteWasmModule, initdbWasmModule, fsBundle: new Blob([data]) };
}

function loadPgliteAssets(): Promise<PgliteAssets> {
  const scope = globalThis as GlobalWithAssets;
  scope[globalAssetsKey] ??= readPgliteAssets().catch((error: unknown) => {
    delete scope[globalAssetsKey];
    throw error;
  });
  return scope[globalAssetsKey];
}

export async function createDb(dataDir?: string): Promise<Db> {
  const db = new PGlite({ dataDir, parsers, ...(await loadPgliteAssets()) });
  try {
    await db.waitReady;
    await db.exec("SET TIME ZONE 'Asia/Taipei'");
    await db.exec(schemaSql);
  } catch (error) {
    // 開到一半失敗：關掉剛建立的實例，資料夾才不會一直被占住
    await closeQuietly(db);
    throw error;
  }
  return db;
}

export function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === uniqueViolationCode;
}

// Next.js 開發模式會重載模組：Promise 放在 globalThis，整個行程才只開一個資料庫
export const globalDbKey = "__campusbusDb";
type GlobalWithDb = typeof globalThis & { [globalDbKey]?: Promise<Db> };

async function openDefaultDb(): Promise<Db> {
  const dataDir = process.env.DATABASE_URL || join(process.cwd(), "work", "pglite");
  if (dataDir.includes("://")) {
    // 連線網址可能帶密碼，訊息不附原值
    throw new Error("DATABASE_URL 要填資料夾路徑，不是連線網址");
  }
  mkdirSync(dataDir, { recursive: true });
  // 沒有 PG_VERSION 代表這個資料庫是這次才新建的，建好後留下專案標記
  const isNew = !existsSync(join(dataDir, "PG_VERSION"));
  const db = await createDb(dataDir);
  try {
    const { rows } = await db.query<{ count: number }>("SELECT count(*)::int AS count FROM users");
    if (rows[0]?.count === 0) await seedDemoData(db, demoDataSchema.parse(demoDataJson));
    await ensureSeedCredentials(db);
    if (isNew) writeFileSync(join(dataDir, dbMarkerFile), "campusbus 專案的本機資料庫，由 getDb 建立\n");
  } catch (error) {
    // 匯入範例資料失敗：先關掉實例再丟出，下一次 getDb 才能重新開
    await closeQuietly(db);
    throw error;
  }
  return db;
}

export function getDb(): Promise<Db> {
  const scope = globalThis as GlobalWithDb;
  scope[globalDbKey] ??= openDefaultDb().catch((error: unknown) => {
    delete scope[globalDbKey];
    throw error;
  });
  return scope[globalDbKey];
}
