import { demoDataSchema } from "../../../contract";
import demoDataJson from "../../../data/demo-data.json";
import { hashPassword } from "../password";
import type { Db } from "./client";

const minPasswordLength = 12;
// 範例帳號（校方、廠商、學生）都用同一個初始密碼登入；名單以 data/demo-data.json 為準
const seedAccounts = demoDataSchema.parse(demoDataJson).users.map(({ id, role }) => ({ id, role }));

// 範例帳號的初始密碼：已經有密碼的不動、不蓋掉；資料庫裡不存在或角色對不上的帳號不寫入
export async function ensureSeedCredentials(
  db: Db,
  password: string | undefined = process.env.SEED_ACCOUNT_PASSWORD,
): Promise<"created" | "kept" | "skipped"> {
  if (password && password.length < minPasswordLength) {
    console.warn(`SEED_ACCOUNT_PASSWORD 少於 ${minPasswordLength} 個字元，不建立範例帳號的密碼。`);
    return "skipped";
  }
  const { rows } = await db.query<{ id: string; role: string; has_password: boolean }>(
    `SELECT u.id, u.role, (c.user_id IS NOT NULL) AS has_password
       FROM users u LEFT JOIN user_credentials c ON c.user_id = u.id
      WHERE u.id = ANY($1::text[])`,
    [seedAccounts.map(account => account.id)],
  );
  const present = rows.filter(row => seedAccounts.some(account => account.id === row.id && account.role === row.role));
  if (present.length === 0) return "skipped";
  const missing = present.filter(row => !row.has_password);
  if (!password) {
    if (missing.length > 0) {
      console.warn(`尚未設定 SEED_ACCOUNT_PASSWORD，範例帳號 ${missing.map(row => row.id).join("、")} 無法登入。`);
    }
    return "skipped";
  }
  let created = 0;
  for (const { id } of missing) {
    const inserted = await db.query(
      "INSERT INTO user_credentials (user_id, password_hash) VALUES ($1, $2) ON CONFLICT (user_id) DO NOTHING",
      [id, await hashPassword(password)],
    );
    created += inserted.affectedRows ?? 0;
  }
  return created > 0 ? "created" : "kept";
}
