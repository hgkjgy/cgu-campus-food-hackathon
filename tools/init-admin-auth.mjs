import pg from "pg";
import { randomBytes, scryptSync } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import process from "node:process";
import console from "node:console";
import { fileURLToPath, URL } from "node:url";

const schemaFile = new URL("../backend/shared/admin-auth-schema.sql", import.meta.url);
const demoFile = new URL("../data/demo-data.json", import.meta.url);

function passwordHash(password) {
  const salt = randomBytes(16).toString("hex");
  return `scrypt:${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

export async function initializeAdminAuth({
  connectionString = process.env.ADMIN_DATABASE_URL,
  password = process.env.SEED_ACCOUNT_PASSWORD,
} = {}) {
  if (!connectionString) throw new Error("請設定 ADMIN_DATABASE_URL。");
  if (!password || password.length < 12) throw new Error("SEED_ACCOUNT_PASSWORD 至少需要 12 個字元。");
  const schema = await readFile(schemaFile, "utf8");
  const { users } = JSON.parse(await readFile(demoFile, "utf8"));
  const admin = users.find(user => user.id === "admin_001");
  if (admin?.role !== "admin") throw new Error("範例資料缺少預建校方帳號。");

  const client = new pg.Client({ connectionString, connectionTimeoutMillis: 5000 });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext('campusfood.admin-auth.init'))");
    await client.query(schema);
    await client.query(
      "INSERT INTO users (id, role, name, password_hash) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING",
      [admin.id, admin.role, admin.name, passwordHash(password)],
    );
    const { rows } = await client.query("SELECT role FROM users WHERE id = $1", [admin.id]);
    if (rows[0]?.role !== "admin") throw new Error("既有 admin_001 的角色不是校方，請確認資料庫設定。");
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.loadEnvFile(fileURLToPath(new URL("../.env", import.meta.url)));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  await initializeAdminAuth();
  console.log("校方帳號已初始化，既有帳號的密碼已保留。");
}
