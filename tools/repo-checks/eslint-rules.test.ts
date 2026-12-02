import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";
import config from "../../eslint.config.js";
import { repoRoot } from "./tracked-files";

type ConfigBlock = { files?: (string | string[])[]; rules?: Record<string, unknown> };

const eslint = new ESLint({ cwd: repoRoot });

async function lintMessages(code: string, filePath: string) {
  const [result] = await eslint.lintText(code, { filePath });
  const messages = result?.messages ?? [];
  // 解析失敗（fatal）沒有 ruleId，不能被當成「沒報錯」
  expect(messages.filter((message) => message.fatal)).toEqual([]);
  return messages;
}

// 只收等級是 error（severity 2）的訊息：warn 在 CI 不會擋下任何人，不算「有報錯」
async function ruleIds(code: string, filePath: string): Promise<string[]> {
  const messages = await lintMessages(code, filePath);
  return messages.filter((message) => message.severity === 2).map((message) => message.ruleId ?? "").filter((id) => id.startsWith("no-restricted"));
}

// Next 外掛的規則多數是 warn（lint 指令用 --max-warnings 0 讓它擋下），所以 error 與 warn 都收
async function nextRuleIds(code: string, filePath: string): Promise<string[]> {
  const messages = await lintMessages(code, filePath);
  return messages.map((message) => message.ruleId ?? "").filter((id) => id.startsWith("@next/next/"));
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

  it("frontend/src/x.tsx 匯入後端仍然會報", async () => {
    const code = `import { x } from "../../backend/shared/x";\nexport const y = x;\n`;
    expect(await ruleIds(code, "frontend/src/x.tsx")).toEqual(["no-restricted-imports"]);
  });
});

describe("app/ 路由層", () => {
  const demoImport = `import demo from "../data/demo-data.json";\nexport const y = demo;\n`;
  const demoDynamic = `export const load = () => import("../data/demo-data.json");\n`;

  it.each(["app/x.ts", "app/x.tsx", "app/x.test.ts", "app/a/b/page.tsx"])("%s 的字串聯集型別報一次", async (path) => {
    expect(await ruleIds(statusUnion, path)).toEqual(["no-restricted-syntax"]);
    expect(await ruleIds(slotUnion, path)).toEqual(["no-restricted-syntax"]);
  });

  it("app/ 的 z.enum 報一次", async () => {
    expect(await ruleIds(zodEnum, "app/x.ts")).toEqual(["no-restricted-syntax"]);
  });

  it("app/ 可以匯入 backend 與 frontend", async () => {
    const backend = `import { x } from "../backend/features/a";\nexport const y = x;\n`;
    const frontend = `import { x } from "../frontend/src/b";\nexport const y = x;\n`;
    const dynamic = `export const a = () => import("../backend/shared/x");\nexport const b = () => import("../frontend/src/x");\n`;
    expect(await ruleIds(backend, "app/x.ts")).toEqual([]);
    expect(await ruleIds(frontend, "app/x.ts")).toEqual([]);
    expect(await ruleIds(dynamic, "app/x.ts")).toEqual([]);
  });

  it.each(["app/x.ts", "app/a/b/page.tsx", "app/api/x/route.ts"])("%s 匯入示範資料報一次", async (path) => {
    expect(await ruleIds(demoImport, path)).toEqual(["no-restricted-imports"]);
    expect(await ruleIds(demoDynamic, path)).toEqual(["no-restricted-syntax"]);
  });

  it("app/ 測試檔匯入示範資料不報", async () => {
    expect(await ruleIds(demoImport, "app/x.test.ts")).toEqual([]);
    expect(await ruleIds(demoDynamic, "app/x.test.ts")).toEqual([]);
    expect(await ruleIds(demoImport, "app/x.test.tsx")).toEqual([]);
  });

  it("示範資料規則沒有蓋掉狀態值規則：同一檔兩種違規都報", async () => {
    expect(await ruleIds(demoImport + statusUnion, "app/x.ts")).toEqual(["no-restricted-imports", "no-restricted-syntax"]);
    expect(await ruleIds(demoDynamic + slotUnion, "app/x.ts")).toEqual(["no-restricted-syntax", "no-restricted-syntax"]);
  });
});

describe("Next 外掛的規則有作用", () => {
  const img = `export const Logo = () => <img src="/a.png" alt="" />;\n`;

  it.each(["app/x.tsx", "frontend/src/x.tsx"])("%s 用 <img> 報 no-img-element", async (path) => {
    expect(await nextRuleIds(img, path)).toEqual(["@next/next/no-img-element"]);
  });
});

describe("每一組自訂規則都有報錯樣本", () => {
  // 新增或修改 eslint.config.js 裡名稱含 no-restricted 的規則區塊時，請在上面補會報錯的樣本，再把該區塊的 files 樣式加進這份清單
  const sampledFiles = ["frontend/**", "frontend/src/**", "backend/**", "app/**"];

  it("設定了名稱含 no-restricted 的規則的區塊，files 都在清單裡", () => {
    const patterns = (config as ConfigBlock[])
      .filter((block) => block.rules !== undefined && Object.keys(block.rules).some((name) => name.includes("no-restricted")))
      .flatMap((block) => (block.files === undefined ? ["(沒有 files：套用到所有檔案)"] : block.files.flat()));
    const missing = patterns.filter((pattern) => !sampledFiles.includes(pattern));
    expect(missing, "這些區塊還沒有會報錯的樣本：請在這個檔案補樣本，再把 files 樣式加進 sampledFiles").toEqual([]);
  });
});

describe("忽略清單", () => {
  it.each([".next/server/app/page.js", ".anything/a/b.ts", "next-env.d.ts"])("%s 被忽略", async (path) => {
    expect(await eslint.isPathIgnored(path)).toBe(true);
  });

  it.each(["app/page.tsx", "backend/x.ts", "eslint.config.js", "tools/hooks/a.mjs"])("%s 沒被忽略", async (path) => {
    expect(await eslint.isPathIgnored(path)).toBe(false);
  });
});
