import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";
import { repoRoot } from "./tracked-files";

const eslint = new ESLint({ cwd: repoRoot });

async function ruleIds(code: string, filePath: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  const messages = result?.messages ?? [];
  // 解析失敗（fatal）沒有 ruleId，不能被當成「沒報錯」
  expect(messages.filter((message) => message.fatal)).toEqual([]);
  return messages.map((message) => message.ruleId ?? "").filter((id) => id.startsWith("no-restricted"));
}

const statusUnion = `export type Status = "pending" | "approved";\n`;
const slotUnion = `export type Slot = "lunch" | "dinner";\n`;
const zodEnum = `import { z } from "zod";\nexport const status = z.enum(["reserved", "collected"]);\n`;

describe("狀態值與時段只在 contract/ 定義", () => {
  it.each(["frontend/src/a.ts", "frontend/src/a.tsx", "frontend/vite.config.ts", "backend/features/orders/a.ts"])("%s 的字串聯集型別報一次", async (path) => {
    expect(await ruleIds(statusUnion, path)).toEqual(["no-restricted-syntax"]);
    expect(await ruleIds(slotUnion, path)).toEqual(["no-restricted-syntax"]);
  });

  it("z.enum 報一次", async () => {
    expect(await ruleIds(zodEnum, "backend/shared/a.ts")).toEqual(["no-restricted-syntax"]);
  });

  it("單純比較不報", async () => {
    const code = `export const isPending = (status: string) => status === "pending";\n`;
    expect(await ruleIds(code, "frontend/src/a.ts")).toEqual([]);
  });

  it("與狀態值無關的聯集與 z.enum 不報", async () => {
    const code = `import { z } from "zod";\nexport type Size = "small" | "large";\nexport const size = z.enum(["small", "large"]);\n`;
    expect(await ruleIds(code, "backend/shared/a.ts")).toEqual([]);
  });

  it("Extract、Exclude 從 contract 型別挑出子集不報", async () => {
    const code = [
      `import type { ApplicationStatus } from "../../contract";`,
      `export type Open = Extract<ApplicationStatus, "pending" | "approved">;`,
      `export type Closed = Exclude<ApplicationStatus, "pending" | "approved">;`,
      ``,
    ].join("\n");
    expect(await ruleIds(code, "frontend/src/a.ts")).toEqual([]);
  });

  it("聯集成員裡的函式參數字面值不報", async () => {
    const code = `export type Handler = ((s: "pending") => void) | null;\n`;
    expect(await ruleIds(code, "frontend/src/a.ts")).toEqual([]);
  });

  it("同樣內容放在 contract/ 不報", async () => {
    expect(await ruleIds(statusUnion + zodEnum, "contract/a.ts")).toEqual([]);
  });
});

describe("前後端不互相匯入", () => {
  const frontendToBackend = `import { x } from "../../backend/shared/x";\nexport const y = x;\n`;

  it.each(["frontend/src/a.ts", "frontend/src/a.tsx", "frontend/src/a.test.ts", "frontend/vite.config.ts"])(
    "%s 匯入後端報一次",
    async (path) => {
      expect(await ruleIds(frontendToBackend, path)).toEqual(["no-restricted-imports"]);
    },
  );

  it("後端匯入前端報一次", async () => {
    expect(await ruleIds(`import { x } from "../../frontend/src/x";\nexport const y = x;\n`, "backend/features/orders/a.ts")).toEqual([
      "no-restricted-imports",
    ]);
  });

  it("兩邊匯入 contract 不報", async () => {
    const code = `import { orderSchema } from "../../contract";\nexport const y = orderSchema;\n`;
    expect(await ruleIds(code, "frontend/src/a.ts")).toEqual([]);
    expect(await ruleIds(code, "backend/features/orders/a.ts")).toEqual([]);
  });

  it.each(["frontend/src/a.ts", "frontend/src/a.test.ts", "frontend/vite.config.ts"])("%s 用 import() 載入後端報一次", async (path) => {
    expect(await ruleIds(`export const load = () => import("../../backend/shared/x");\n`, path)).toEqual(["no-restricted-syntax"]);
  });

  it("後端用 import() 載入前端報一次", async () => {
    const code = `export const load = () => import("../../../frontend/src/x");\n`;
    expect(await ruleIds(code, "backend/features/orders/a.ts")).toEqual(["no-restricted-syntax"]);
  });

  it("import() 載入 contract 與名字只是長得像的路徑不報", async () => {
    const code = `export const a = () => import("../../contract");\nexport const b = () => import("./backend-helpers");\n`;
    expect(await ruleIds(code, "frontend/src/a.ts")).toEqual([]);
  });
});

describe("正式前端不匯入示範資料", () => {
  const code = `import demo from "../../data/demo-data.json";\nexport const y = demo;\n`;
  const dynamicCode = `export const load = () => import("../../data/demo-data.json");\n`;

  it("frontend/src/x.ts 匯入會報", async () => {
    expect(await ruleIds(code, "frontend/src/x.ts")).toEqual(["no-restricted-imports"]);
  });

  it("frontend/src/x.test.ts 不報", async () => {
    expect(await ruleIds(code, "frontend/src/x.test.ts")).toEqual([]);
  });

  it("import() 載入示範資料：正式檔會報，測試檔不報", async () => {
    expect(await ruleIds(dynamicCode, "frontend/src/x.ts")).toEqual(["no-restricted-syntax"]);
    expect(await ruleIds(dynamicCode, "frontend/src/x.test.ts")).toEqual([]);
  });

  it("示範資料規則沒有蓋掉前後端邊界規則", async () => {
    const mixed = `import { x } from "../../backend/shared/x";\nexport const y = x;\n`;
    expect(await ruleIds(mixed, "frontend/src/x.ts")).toEqual(["no-restricted-imports"]);
  });

  it("示範資料規則沒有蓋掉狀態值與 import() 規則", async () => {
    expect(await ruleIds(statusUnion, "frontend/src/x.ts")).toEqual(["no-restricted-syntax"]);
    expect(await ruleIds(`export const load = () => import("../../backend/x");\n`, "frontend/src/x.ts")).toEqual(["no-restricted-syntax"]);
  });
});
