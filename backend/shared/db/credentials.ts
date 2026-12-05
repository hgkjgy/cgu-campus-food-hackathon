import { hashPassword } from "../password";
import type { Db } from "./client";

const seedAdminId = "admin_001";
const minPasswordLength = 12;

// 校方預建帳號 admin_001 的初始密碼：已經有密碼就不動，不會蓋掉
export async function ensureSeedCredentials(
  db: Db,
  password: string | undefined = process.env.SEED_ACCOUNT_PASSWORD,
): Promise<"created" | "kept" | "skipped"> {
  if (password && password.length < minPasswordLength) {
    console.warn(`SEED_ACCOUNT_PASSWORD 少於 ${minPasswordLength} 個字元，不建立 ${seedAdminId} 的密碼。`);
    return "skipped";
  }
  const { rows } = await db.query<{ role: string }>("SELECT role FROM users WHERE id = $1", [seedAdminId]);
  if (rows[0]?.role !== "admin") return "skipped";
  if (!password) {
    const existing = await db.query("SELECT 1 FROM user_credentials WHERE user_id = $1", [seedAdminId]);
    if (existing.rows.length === 0) console.warn(`尚未設定 SEED_ACCOUNT_PASSWORD，校方帳號 ${seedAdminId} 無法登入。`);
    return "skipped";
  }
  const inserted = await db.query(
    "INSERT INTO user_credentials (user_id, password_hash) VALUES ($1, $2) ON CONFLICT (user_id) DO NOTHING",
    [seedAdminId, await hashPassword(password)],
  );
  return inserted.affectedRows === 1 ? "created" : "kept";
}
