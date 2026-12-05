import type { Violation } from "./tracked-files";
import { isPublicHtmlPage } from "./scope";

const featureFile = /^backend\/features\/([^/]+)\/.+/;
const testFile = /\.test\.ts$/;
const forbiddenSource = /\.(?:js|jsx|mjs|cjs|html?)$/i;
const typescriptOnlyRoots = ["backend/features/", "backend/shared/", "frontend/src/", "app/"];

export function checkTestSlots(paths: string[]): Violation[] {
  const sourceByFeature = new Map<string, string>();
  for (const path of paths) {
    const feature = featureFile.exec(path)?.[1];
    if (feature === undefined || !path.endsWith(".ts") || path.endsWith(".d.ts") || testFile.test(path)) continue;
    if (!sourceByFeature.has(feature)) sourceByFeature.set(feature, path);
  }

  const violations: Violation[] = [];
  for (const [feature, source] of sourceByFeature) {
    if (!paths.some((path) => isTestFor(feature, path))) {
      violations.push({
        rule: "missing-test",
        file: source,
        line: 1,
        message: `後端功能 ${feature} 有程式但沒有測試：請在 backend/features/${feature}/ 內補上 *.test.ts，或在 backend/tests/ 補上檔名以 ${feature}. 或 ${feature}- 開頭的 *.test.ts。`,
      });
    }
  }
  return violations;
}

function isTestFor(feature: string, path: string): boolean {
  if (!testFile.test(path)) return false;
  if (path.startsWith(`backend/features/${feature}/`)) return true;
  const name = path.split("/").pop() ?? path;
  return path.startsWith("backend/tests/") && (name.startsWith(`${feature}.`) || name.startsWith(`${feature}-`));
}

export function checkTypescriptOnly(paths: string[]): Violation[] {
  return paths
    .filter((path) => isPublicHtmlPage(path) || (forbiddenSource.test(path) && typescriptOnlyRoots.some((root) => path.startsWith(root))))
    .map((path) => ({
      rule: "typescript-only",
      file: path,
      line: 1,
      message: "後端與前端原始碼只能用 TypeScript，請改成 .ts 或 .tsx，業務頁面使用 app/ 下的 page.tsx。",
    }));
}
