import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { verifyPassword } from "../password";
import { ensureSeedCredentials } from "./credentials";
import { createTestDb, type Db } from "./index";

// Windows 的 CI 上開 PGlite 要好幾秒，hook 的時間上限放寬。
vi.setConfig({ hookTimeout: 30_000 });

const strongPassword = "correct-horse-battery";
const seedUserIds = [
  "admin_001", "student_001", "student_002",
  "vendor_user_001", "vendor_user_002", "vendor_user_003", "vendor_user_004", "vendor_user_005",
];
let db: Db;

beforeAll(async () => {
  db = await createTestDb({ seed: true });
});

afterAll(async () => {
  await db.close();
});

beforeEach(async () => {
  await db.query("DELETE FROM user_credentials");
});

async function storedHashes(): Promise<string[]> {
  const { rows } = await db.query<{ password_hash: string }>("SELECT password_hash FROM user_credentials");
  return rows.map((row) => row.password_hash);
}

describe("ensureSeedCredentials", () => {
  it("沒有密碼時為所有範例帳號（校方、廠商、學生）建立，雜湊能驗證原密碼", async () => {
    expect(await ensureSeedCredentials(db, strongPassword)).toBe("created");
    const { rows } = await db.query<{ user_id: string; password_hash: string }>(
      "SELECT * FROM user_credentials ORDER BY user_id",
    );
    expect(rows.map(row => row.user_id)).toEqual(seedUserIds);
    for (const row of rows) {
      expect(row.password_hash).not.toContain(strongPassword);
      expect(await verifyPassword(strongPassword, row.password_hash)).toBe(true);
    }
  });

  it("只有部分帳號有密碼時補上缺的，已有的不蓋掉", async () => {
    await ensureSeedCredentials(db, strongPassword);
    await db.query("DELETE FROM user_credentials WHERE user_id <> 'admin_001'");
    expect(await ensureSeedCredentials(db, "another-password-123")).toBe("created");
    const { rows } = await db.query<{ user_id: string; password_hash: string }>(
      "SELECT * FROM user_credentials ORDER BY user_id",
    );
    expect(rows.map(row => row.user_id)).toEqual(seedUserIds);
    for (const row of rows) {
      const expected = row.user_id === "admin_001" ? strongPassword : "another-password-123";
      expect(await verifyPassword(expected, row.password_hash), row.user_id).toBe(true);
    }
  });

  it("已經有密碼時回 kept，不蓋掉舊密碼", async () => {
    await ensureSeedCredentials(db, strongPassword);
    expect(await ensureSeedCredentials(db, "another-password-123")).toBe("kept");
    const hashes = await storedHashes();
    expect(hashes).toHaveLength(seedUserIds.length);
    for (const hash of hashes) {
      expect(await verifyPassword(strongPassword, hash)).toBe(true);
      expect(await verifyPassword("another-password-123", hash)).toBe(false);
    }
  });

  it("密碼沒設或少於 12 個字元時不寫入", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      expect(await ensureSeedCredentials(db, undefined)).toBe("skipped");
      expect(await ensureSeedCredentials(db, "")).toBe("skipped");
      warn.mockClear();
      expect(await ensureSeedCredentials(db, "short-pw-11")).toBe("skipped");
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]?.[0])).not.toContain("short-pw-11");
      expect(await ensureSeedCredentials(db, "x".repeat(12))).toBe("created");
    } finally {
      warn.mockRestore();
    }
    expect(await storedHashes()).toHaveLength(seedUserIds.length);
  });

  it("密碼沒設（undefined 或空字串）而且範例帳號還沒有密碼時警告，回 skipped", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      expect(await ensureSeedCredentials(db, undefined)).toBe("skipped");
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]?.[0])).toContain("SEED_ACCOUNT_PASSWORD");
      expect(await ensureSeedCredentials(db, "")).toBe("skipped");
      expect(warn).toHaveBeenCalledTimes(2);
    } finally {
      warn.mockRestore();
    }
    expect(await storedHashes()).toHaveLength(0);
  });

  it("密碼沒設但範例帳號都已經有密碼時不警告", async () => {
    await ensureSeedCredentials(db, strongPassword);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      expect(await ensureSeedCredentials(db, undefined)).toBe("skipped");
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
    expect(await storedHashes()).toHaveLength(seedUserIds.length);
  });

  it("沒設密碼的參數時讀 SEED_ACCOUNT_PASSWORD", async () => {
    vi.stubEnv("SEED_ACCOUNT_PASSWORD", strongPassword);
    try {
      expect(await ensureSeedCredentials(db)).toBe("created");
    } finally {
      vi.unstubAllEnvs();
    }
    const hashes = await storedHashes();
    expect(hashes).toHaveLength(seedUserIds.length);
    expect(await verifyPassword(strongPassword, hashes[0] ?? "")).toBe(true);
  });

  it("帳號不存在或角色與範例資料不符時不寫入那個帳號", async () => {
    await db.query("UPDATE users SET role = 'student' WHERE id = 'admin_001'");
    try {
      expect(await ensureSeedCredentials(db, strongPassword)).toBe("created");
      const { rows } = await db.query<{ user_id: string }>("SELECT user_id FROM user_credentials ORDER BY user_id");
      expect(rows.map(row => row.user_id)).toEqual(seedUserIds.filter(id => id !== "admin_001"));
    } finally {
      await db.query("UPDATE users SET role = 'admin' WHERE id = 'admin_001'");
      await db.query("DELETE FROM user_credentials");
    }
    const empty = await createTestDb();
    try {
      expect(await ensureSeedCredentials(empty, strongPassword)).toBe("skipped");
      const { rows } = await empty.query<{ n: number }>("SELECT count(*)::int AS n FROM user_credentials");
      expect(rows[0]?.n).toBe(0);
    } finally {
      await empty.close();
    }
    expect(await storedHashes()).toHaveLength(0);
  });
});
