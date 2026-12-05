import demoDataJson from "../../../data/demo-data.json";
import { demoDataSchema } from "../../../contract";
import { createDb, type Db } from "./client";
import { seedDemoData } from "./seed";

// 給功能測試用：記憶體資料庫，每次呼叫都是全新的一個
export async function createTestDb(options: { seed?: boolean } = {}): Promise<Db> {
  const db = await createDb();
  if (options.seed) await seedDemoData(db, demoDataSchema.parse(demoDataJson));
  return db;
}
