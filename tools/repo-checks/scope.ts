import type { Violation } from "./tracked-files";

// 已知目錄的唯一來源：vitest.config.ts 的 include 由它產生，tsconfig.json 的 include 必須涵蓋它
export const sourceRoots = ["app", "backend", "frontend", "contract", "tools"];

// 允許放在根目錄的程式檔（工具的設定檔）
export const rootConfigFiles = ["eslint.config.js", "next.config.ts", "vitest.config.ts"];

const sourceExtension = /\.(?:[cm]?[jt]s|[jt]sx)$/;

export function isPublicHtmlPage(path: string): boolean {
  return path.startsWith("public/") && /\.html?$/i.test(path);
}

export function checkSourceScope(paths: string[]): Violation[] {
  const violations: Violation[] = [];
  for (const path of paths) {
    if (isPublicHtmlPage(path)) {
      violations.push({ rule: "source-scope", file: path, line: 1, message: "public/ 的 HTML 頁面會繞過型別與路由檢查，請將業務頁面改為 app/ 下的 page.tsx。" });
      continue;
    }
    if (!sourceExtension.test(path)) continue;
    const parts = path.split("/");
    const inRoot = parts.length > 1 && sourceRoots.includes(parts[0] ?? "");
    if (inRoot || rootConfigFiles.includes(path)) continue;
    const message = parts.length === 1
      ? `根目錄只放工具規定必須在根目錄的設定檔，${path} 不在允許清單內。如果它是 Next.js 或其他工具規定要放根目錄的檔案（例如 proxy.ts、instrumentation.ts、postcss.config.mjs），請把檔名加進 tools/repo-checks/scope.ts 的 rootConfigFiles；否則請移到已知目錄（${sourceRoots.join("、")}）。`
      : `程式檔 ${path} 不在型別檢查與測試的範圍內，寫錯也不會被擋：請移到已知目錄（${sourceRoots.join("、")}），或在 tools/repo-checks/scope.ts 把新目錄加進清單並同步 tsconfig.json 的 include。`;
    violations.push({ rule: "source-scope", file: path, line: 1, message });
  }
  return violations;
}

// 涵蓋整個目錄的寫法：目錄名本身，或 <目錄>/** 、<目錄>/**/*；<目錄>/components 這類只涵蓋一部分，不算
function coversRoot(entry: string, root: string): boolean {
  return entry === root || entry === `${root}/**` || entry === `${root}/**/*`;
}

export function checkScopeConfig(tsconfigInclude: string[], configFile: string, tsconfigExclude: string[] = []): Violation[] {
  const missing = sourceRoots
    .filter((root) => !tsconfigInclude.some((entry) => coversRoot(entry, root)))
    .map((root) => ({
      rule: "scope-config",
      file: configFile,
      line: 1,
      message: `已知目錄「${root}」不在 ${configFile} 的 include 裡（要寫「${root}」或「${root}/**」，只涵蓋一部分不算）：tsc 看不到它。請把它加進 include，或從 tools/repo-checks/scope.ts 的 sourceRoots 拿掉。`,
    }));
  const excluded = tsconfigExclude
    .filter((entry) => sourceRoots.some((root) => entry === root || entry.startsWith(`${root}/`)))
    .map((entry) => ({
      rule: "scope-config",
      file: configFile,
      line: 1,
      message: `${configFile} 的 exclude 含「${entry}」：已知目錄（${sourceRoots.join("、")}）底下的檔案不能被排除，否則 tsc 看不到它們。請把它從 exclude 拿掉。`,
    }));
  return [...missing, ...excluded];
}
