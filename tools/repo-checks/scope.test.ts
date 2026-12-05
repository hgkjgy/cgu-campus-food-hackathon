import { describe, expect, it } from "vitest";
import vitestConfig from "../../vitest.config";
import { checkScopeConfig, checkSourceScope, rootConfigFiles, sourceRoots } from "./scope";
import { listTrackedFiles } from "./tracked-files";

function scopeFiles(paths: string[]): string[] {
  return checkSourceScope(paths).map((violation) => violation.file);
}

describe("程式檔必須在已知目錄內", () => {
  it("public 下的獨立 HTML 頁面必須改成應用程式路由", () => {
    const path = "public/school-admin.html";
    expect(checkSourceScope([path, "public/images/student/truck.webp", "docs/example.html"]))
      .toMatchObject([{ rule: "source-scope", file: path }]);
  });

  it.each(["src/a.ts", "lib/x.tsx", "scripts/run.mjs", "foo.ts", "types.d.ts", "a.cjs", "b.jsx", "c.mts", "d.cts", "e.js"])(
    "%s 被擋",
    (path) => {
      const violations = checkSourceScope([path]);
      expect(violations.map((violation) => violation.rule)).toEqual(["source-scope"]);
      expect(violations[0]?.file).toBe(path);
    },
  );

  it("一次給多個路徑時，每個壞檔各報一筆", () => {
    expect(scopeFiles(["src/a.ts", "app/page.tsx", "lib/x.tsx"])).toEqual(["src/a.ts", "lib/x.tsx"]);
  });

  it("訊息說明怎麼改", () => {
    const [violation] = checkSourceScope(["src/a.ts"]);
    expect(violation?.message).toContain("tools/repo-checks/scope.ts");
    expect(violation?.message).toContain("tsconfig.json");
  });

  it("根目錄的檔訊息說明 rootConfigFiles，不說不在型別檢查範圍", () => {
    const [violation] = checkSourceScope(["proxy.ts"]);
    expect(violation?.message).toContain("rootConfigFiles");
    expect(violation?.message).toContain("tools/repo-checks/scope.ts");
    expect(violation?.message).not.toContain("不在型別檢查");
  });

  it("非根目錄的檔訊息不提 rootConfigFiles", () => {
    const [violation] = checkSourceScope(["src/a.ts"]);
    expect(violation?.message).not.toContain("rootConfigFiles");
  });

  it.each([
    "app/page.tsx",
    "backend/features/a/b.ts",
    "tools/smoke.mjs",
    "eslint.config.js",
    "next.config.ts",
    "vitest.config.ts",
    "docs/a.md",
    "data/demo-data.json",
    ".githooks/pre-push",
    "package.json",
  ])("%s 不誤判", (path) => {
    expect(checkSourceScope([path])).toEqual([]);
  });

  it("目錄名只是開頭相同不算已知目錄", () => {
    expect(scopeFiles(["application/a.ts", "tools-extra/a.ts"])).toEqual(["application/a.ts", "tools-extra/a.ts"]);
  });
});

describe("已知目錄與設定檔一致", () => {
  const complete = [...sourceRoots, "*.ts"];

  it("tsconfig 的 include 缺一個目錄就報一筆", () => {
    const violations = checkScopeConfig(complete.filter((entry) => entry !== "app"), "tsconfig.json");
    expect(violations.map((violation) => violation.rule)).toEqual(["scope-config"]);
    expect(violations[0]?.message).toContain("app");
  });

  it("違規訊息與 file 欄位用實際的設定檔名", () => {
    const [violation] = checkScopeConfig(complete.filter((entry) => entry !== "app"), "tsconfig.check.json");
    expect(violation?.file).toBe("tsconfig.check.json");
    expect(violation?.message).toContain("tsconfig.check.json");
    expect(violation?.message).not.toContain("tsconfig.json");
  });

  it("每個目錄都在就不報；寫成目錄加萬用字元也算", () => {
    expect(checkScopeConfig(complete, "tsconfig.json")).toEqual([]);
    expect(checkScopeConfig(sourceRoots.map((root) => `${root}/**/*`), "tsconfig.json")).toEqual([]);
  });

  it("只是開頭相同的項目不算", () => {
    expect(
      checkScopeConfig([...sourceRoots.filter((root) => root !== "app"), "application"], "tsconfig.json").map((violation) => violation.rule),
    ).toEqual(["scope-config"]);
  });

  it.each(["app/components", "app/only.ts", "app/*.ts"])("include 只寫 %s 不算涵蓋 app", (entry) => {
    const include = [...complete.filter((item) => item !== "app"), entry];
    expect(checkScopeConfig(include, "tsconfig.json").map((violation) => violation.rule)).toEqual(["scope-config"]);
  });

  it("寫成 app/** 算涵蓋", () => {
    expect(checkScopeConfig([...complete.filter((item) => item !== "app"), "app/**"], "tsconfig.json")).toEqual([]);
  });

  it.each(["app", "backend/features", "tools/", "app/page.tsx"])("exclude 含 %s 報一筆", (entry) => {
    const violations = checkScopeConfig(complete, "tsconfig.json", ["node_modules", entry]);
    expect(violations.map((violation) => violation.rule)).toEqual(["scope-config"]);
    expect(violations[0]?.message).toContain(entry);
  });

  it("exclude 是 node_modules、.next、next-env.d.ts 不報；省略也不報", () => {
    expect(checkScopeConfig(complete, "tsconfig.json", ["node_modules", ".next", "next-env.d.ts"])).toEqual([]);
    expect(checkScopeConfig(complete, "tsconfig.json")).toEqual([]);
  });

  it("exclude 只是開頭相同的名稱不算已知目錄", () => {
    expect(checkScopeConfig(complete, "tsconfig.json", ["application", "tools-extra/a"])).toEqual([]);
  });

  it("Vitest 的 include 由已知目錄產生", () => {
    const include = vitestConfig.test?.include ?? [];
    expect(include).toHaveLength(sourceRoots.length);
    for (const root of sourceRoots) expect(include).toContain(`${root}/**/*.{test,spec}.{ts,tsx}`);
  });

  it("根目錄設定檔清單含 vitest.config.ts", () => {
    expect(rootConfigFiles).toContain("vitest.config.ts");
  });
});

describe("真正的 repo", () => {
  const files = listTrackedFiles();

  it("所有程式檔都在已知目錄內", () => {
    expect(checkSourceScope(files.map((file) => file.path))).toEqual([]);
  });

  function readJson(path: string): unknown {
    const file = files.find((entry) => entry.path === path);
    expect(file, `${path} 不在檔案清單裡`).toBeDefined();
    return JSON.parse(file?.content ?? "{}");
  }

  function includeOf(path: string): string[] {
    const parsed = readJson(path);
    return typeof parsed === "object" && parsed !== null && "include" in parsed && Array.isArray(parsed.include)
      ? parsed.include.filter((entry): entry is string => typeof entry === "string")
      : [];
  }

  function excludeOf(path: string): string[] {
    const parsed = readJson(path);
    return typeof parsed === "object" && parsed !== null && "exclude" in parsed && Array.isArray(parsed.exclude)
      ? parsed.exclude.filter((entry): entry is string => typeof entry === "string")
      : [];
  }

  it.each(["tsconfig.json", "tsconfig.check.json"])("%s 的 include 涵蓋所有已知目錄，exclude 不排除它們", (path) => {
    const include = includeOf(path);
    expect(include.length).toBeGreaterThan(0);
    expect(excludeOf(path).length).toBeGreaterThan(0);
    expect(checkScopeConfig(include, path, excludeOf(path))).toEqual([]);
  });

  it("型別檢查用的 tsconfig.check.json 不依賴建置產物", () => {
    expect(includeOf("tsconfig.check.json").filter((entry) => entry.startsWith(".next"))).toEqual([]);
  });

  it("typecheck script 用 tsconfig.check.json", () => {
    const parsed = readJson("package.json");
    const scripts = typeof parsed === "object" && parsed !== null && "scripts" in parsed ? parsed.scripts : undefined;
    const typecheck = typeof scripts === "object" && scripts !== null && "typecheck" in scripts ? scripts.typecheck : undefined;
    expect(typecheck).toEqual(expect.stringContaining("tsconfig.check.json"));
  });
});
