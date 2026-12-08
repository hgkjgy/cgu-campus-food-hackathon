import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { demoDataSchema, reviewSchema } from "../../../contract";
import demoDataJson from "../../../data/demo-data.json";
import { globalDbKey } from "./client";
import { createDb, dbMarkerFile, getDb, isUniqueViolation, schemaSql, seedDemoData, type Db } from "./index";

// Windows 的 CI 上開存檔模式的 PGlite 要好幾秒，預設的 5 秒上限太緊。
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

type GlobalWithDb =typeof globalThis & { [globalDbKey]?: Promise<Db> };

let tempRoot: string;

beforeAll(async () => {
  tempRoot = await mkdtemp(join(tmpdir(), "campusbus-db-"));
});

afterAll(async () => {
  // Windows 可能稍晚才釋放剛關閉的資料庫檔案。
  await rm(tempRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

async function userCount(db: Db): Promise<number> {
  const { rows } = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM users");
  return rows[0]?.n ?? -1;
}

describe("createDb", () => {
  it("存檔模式：關閉後在同一個資料夾再開，資料還在", async () => {
    const dataDir = join(tempRoot, "persist");

    const first = await createDb(dataDir);
    await first.query("INSERT INTO users (id, role, name) VALUES ('user_keep', 'student', '留下來')");
    await first.close();

    const second = await createDb(dataDir);
    try {
      const { rows } = await second.query("SELECT id, name FROM users");
      expect(rows).toEqual([{ id: "user_keep", name: "留下來" }]);
    } finally {
      await second.close();
    }
  });

  it("同一個實例再執行一次 schemaSql 不出錯、也不清掉資料", async () => {
    const db = await createDb();
    try {
      await db.query("INSERT INTO users (id, role, name) VALUES ('user_keep', 'student', '留下來')");
      await db.exec(schemaSql);
      expect(await userCount(db)).toBe(1);
    } finally {
      await db.close();
    }
  });

  it("工作階段時區是 Asia/Taipei", async () => {
    const db = await createDb();
    try {
      const { rows } = await db.query<{ TimeZone: string }>("SHOW TIME ZONE");
      expect(rows[0]?.TimeZone).toBe("Asia/Taipei");
    } finally {
      await db.close();
    }
  });
});

describe("isUniqueViolation", () => {
  it("只認唯一限制違反的錯誤", async () => {
    const db = await createDb();
    try {
      await db.query("INSERT INTO locations (id, name) VALUES ('location_001', '甲')");
      const unique = await db.query("INSERT INTO locations (id, name) VALUES ('location_001', '乙')").catch((e: unknown) => e);
      const check = await db.query("INSERT INTO locations (id, name) VALUES ('location_002', '')").catch((e: unknown) => e);
      expect(isUniqueViolation(unique)).toBe(true);
      expect(isUniqueViolation(check)).toBe(false);
      expect(isUniqueViolation(new Error("一般錯誤"))).toBe(false);
      expect(isUniqueViolation(null)).toBe(false);
    } finally {
      await db.close();
    }
  });
});

describe("timestamptz 讀出格式", () => {
  it("帶小數秒的值也讀成以 +08:00 結尾、通過契約的 ISO 8601", async () => {
    const db = await createDb();
    try {
      const { rows } = await db.query<{ now: string; half: string }>(
        "SELECT now() AS now, '2026-12-05 00:00:00.5+08'::timestamptz AS half",
      );
      const [row] = rows;
      expect(row?.half).toBe("2026-12-05T00:00:00.5+08:00");
      for (const value of [row?.now, row?.half]) {
        expect(value?.endsWith("+08:00")).toBe(true);
        expect(reviewSchema.shape.created_at.safeParse(value).success).toBe(true);
      }
    } finally {
      await db.close();
    }
  });
});

describe("createDb 開到一半失敗", () => {
  it("執行 schemaSql 失敗時關掉剛建立的實例", async () => {
    const close = vi.spyOn(PGlite.prototype, "close");
    const exec = vi.spyOn(PGlite.prototype, "exec").mockImplementation((sql) => {
      if (sql === schemaSql) return Promise.reject(new Error("建表失敗"));
      return Promise.resolve([]);
    });
    try {
      await expect(createDb()).rejects.toThrow("建表失敗");
      const opened = exec.mock.contexts[0] as PGlite;
      expect(opened.closed).toBe(true);
      expect(close.mock.contexts).toContain(opened);
    } finally {
      exec.mockRestore();
      close.mockRestore();
    }
  });

  it("關閉實例自己也失敗時，丟出的仍是原本的錯誤", async () => {
    const close = vi.spyOn(PGlite.prototype, "close");
    const exec = vi.spyOn(PGlite.prototype, "exec").mockImplementation((sql) => {
      if (sql !== schemaSql) return Promise.resolve([]);
      // 建表失敗之後，開啟流程才會去關實例：這時關閉也失敗
      close.mockRejectedValue(new Error("關閉失敗"));
      return Promise.reject(new Error("建表失敗"));
    });
    const opened: PGlite[] = [];
    try {
      await expect(createDb()).rejects.toThrow("建表失敗");
      opened.push(exec.mock.contexts[0] as PGlite);
    } finally {
      exec.mockRestore();
      close.mockRestore();
      await Promise.all(opened.map((db) => db.close()));
    }
  });
});

describe("getDb", () => {
  const scope = globalThis as GlobalWithDb;
  const originalUrl = process.env.DATABASE_URL;

  async function resetCache(): Promise<void> {
    const cached = scope[globalDbKey];
    delete scope[globalDbKey];
    if (cached) await (await cached).close();
  }

  beforeEach(async () => {
    await resetCache();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await resetCache();
    if (originalUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalUrl;
  });

  it("整個行程只開一個資料庫，而且已有範例資料", async () => {
    process.env.DATABASE_URL = join(tempRoot, "singleton");

    const first = await getDb();
    const second = await getDb();

    // 不直接 toBe：失敗時會把整個資料庫物件印出來
    expect(second === first).toBe(true);
    expect(await userCount(first)).toBe(8);
  });

  it("同時呼叫兩次拿到同一個實例", async () => {
    process.env.DATABASE_URL = join(tempRoot, "concurrent");

    const [first, second] = await Promise.all([getDb(), getDb()]);

    expect(second === first).toBe(true);
  });

  it("模組被重新載入後仍拿到同一個實例", async () => {
    process.env.DATABASE_URL = join(tempRoot, "reload");
    const first = await getDb();

    vi.resetModules();
    const reloaded = await import("./client");
    const second = await reloaded.getDb();

    expect(second === first).toBe(true);
  });

  it("匯入範例資料失敗時關掉實例，排除原因後再呼叫就成功", async () => {
    const brokenDir = join(tempRoot, "broken");
    const prepared = await createDb(brokenDir);
    // users 是空的，但 locations 已有同 id 的列：匯入會撞主鍵
    await prepared.query("INSERT INTO locations (id, name) VALUES ('location_001', '擋路')");
    await prepared.close();

    const close = vi.spyOn(PGlite.prototype, "close");
    process.env.DATABASE_URL = brokenDir;
    await expect(getDb()).rejects.toThrow();
    expect(close).toHaveBeenCalledTimes(1);
    expect(scope[globalDbKey]).toBeUndefined();

    process.env.DATABASE_URL = join(tempRoot, "recovered");
    expect(await userCount(await getDb())).toBe(8);
  });

  it("匯入範例資料失敗而且關閉也失敗時，丟出的仍是匯入的錯誤", async () => {
    const brokenDir = join(tempRoot, "broken-close");
    const prepared = await createDb(brokenDir);
    await prepared.query("INSERT INTO locations (id, name) VALUES ('location_001', '擋路')");
    await prepared.close();

    const close = vi.spyOn(PGlite.prototype, "close").mockRejectedValue(new Error("關閉失敗"));
    process.env.DATABASE_URL = brokenDir;
    try {
      const error: unknown = await getDb().catch((e: unknown) => e);
      expect(close).toHaveBeenCalledTimes(1);
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).not.toContain("關閉失敗");
    } finally {
      const [opened] = close.mock.contexts;
      close.mockRestore();
      if (opened instanceof PGlite) await opened.close();
    }
  });

  it("getDb 新建資料夾後留下專案標記檔", async () => {
    const dataDir = join(tempRoot, "marked");
    process.env.DATABASE_URL = dataDir;

    await getDb();

    expect(existsSync(join(dataDir, dbMarkerFile))).toBe(true);
  });

  it("帶著標記檔的資料夾關閉後用 createDb 重開，資料還在", async () => {
    const dataDir = join(tempRoot, "marked-reopen");
    process.env.DATABASE_URL = dataDir;
    await getDb();
    await resetCache();

    const reopened = await createDb(dataDir);
    try {
      expect(existsSync(join(dataDir, dbMarkerFile))).toBe(true);
      expect(await userCount(reopened)).toBe(8);
    } finally {
      await reopened.close();
    }
  });

  it("原本就存在的資料庫資料夾，getDb 不補寫標記檔", async () => {
    const dataDir = join(tempRoot, "preexisting");
    const prepared = await createDb(dataDir);
    await prepared.close();
    process.env.DATABASE_URL = dataDir;

    await getDb();

    expect(existsSync(join(dataDir, dbMarkerFile))).toBe(false);
  });

  async function credentialUserIds(db: Db): Promise<string[]> {
    const { rows } = await db.query<{ user_id: string }>("SELECT user_id FROM user_credentials ORDER BY user_id");
    return rows.map((row) => row.user_id);
  }

  const seedUserIds = [
    "admin_001", "student_001", "student_002",
    "vendor_user_001", "vendor_user_002", "vendor_user_003", "vendor_user_004", "vendor_user_005",
  ];

  it("新的資料夾：getDb 為所有範例帳號建立密碼", async () => {
    vi.stubEnv("SEED_ACCOUNT_PASSWORD", "seed-password-123");
    try {
      process.env.DATABASE_URL = join(tempRoot, "seed-new");

      expect(await credentialUserIds(await getDb())).toEqual(seedUserIds);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("既有資料庫升級：只有 admin_001 有密碼的舊資料庫，getDb 補上其餘範例帳號且不動舊密碼", async () => {
    const dataDir = join(tempRoot, "seed-upgrade");
    const prepared = await createDb(dataDir);
    await seedDemoData(prepared, demoDataSchema.parse(demoDataJson));
    await prepared.query("INSERT INTO user_credentials (user_id, password_hash) VALUES ('admin_001', 'old-hash')");
    expect(await credentialUserIds(prepared)).toEqual(["admin_001"]);
    await prepared.close();

    vi.stubEnv("SEED_ACCOUNT_PASSWORD", "seed-password-123");
    try {
      process.env.DATABASE_URL = dataDir;

      const db = await getDb();
      expect(await credentialUserIds(db)).toEqual(seedUserIds);
      const { rows } = await db.query<{ password_hash: string }>(
        "SELECT password_hash FROM user_credentials WHERE user_id = 'admin_001'",
      );
      expect(rows[0]?.password_hash).toBe("old-hash");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("DATABASE_URL 的連線網址帶密碼時，錯誤訊息不含密碼", async () => {
    process.env.DATABASE_URL = "postgres://u:s3cret@host/db";

    const error: unknown = await getDb().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain("資料夾路徑");
    expect((error as Error).message).not.toContain("s3cret");
  });

  it("DATABASE_URL 填成連線網址時丟出說明，也不建立資料夾", async () => {
    const value = `${join(tempRoot, "url-like")}://user@host/db`;
    process.env.DATABASE_URL = value;

    await expect(getDb()).rejects.toThrow("資料夾路徑");
    expect(existsSync(value)).toBe(false);
    expect(scope[globalDbKey]).toBeUndefined();
  });
});
