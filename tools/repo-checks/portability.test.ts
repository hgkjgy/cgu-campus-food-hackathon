import { describe, expect, it } from "vitest";
import { checkCaseCollisions, checkHookFile, checkHookModes, checkNpmScripts } from "./portability";
import { listTrackedFiles, repoRoot, runGit } from "./tracked-files";

// 樣本用拼接組出來，原始碼本身才不會被自己的掃描抓到
const quote = "'";
const packageWith = (script: string) => JSON.stringify({ scripts: { build: script } }, null, 2);

function scriptRules(script: string): string[] {
  return checkNpmScripts("package.json", packageWith(script)).map((violation) => violation.rule);
}

describe("只差大小寫的路徑", () => {
  it("同目錄的 File.ts 與 file.ts 被擋", () => {
    expect(checkCaseCollisions(["a/File.ts", "a/file.ts"]).map((violation) => violation.rule)).toEqual(["case-collision"]);
  });

  it("目錄層只差大小寫也被擋", () => {
    expect(checkCaseCollisions(["Docs/a.md", "docs/b.md"]).map((violation) => violation.rule)).toEqual(["case-collision"]);
  });

  it("不同名稱與同一路徑不誤判", () => {
    expect(checkCaseCollisions(["a/file.ts", "a/other.ts", "b/file.ts", "a/file.ts"])).toEqual([]);
  });
});

describe("不能跨平台的 npm scripts", () => {
  it.each([
    "rm -rf dist",
    "mkdir -p out",
    "cp a b",
    "mv a b",
    "touch x",
    "cat a.txt",
    "export A=1",
    "vitest run && rm -rf dist",
    "vitest run; touch x",
    "a || cp a b",
    "vitest | cat",
    "vitest & touch x",
  ])("%s 被擋", (script) => {
    expect(scriptRules(script)).toContain("npm-script-portability");
  });

  it("行內環境變數被擋", () => {
    expect(scriptRules("NODE_ENV=test vitest")).toEqual(["npm-script-portability"]);
  });

  it("單引號被擋", () => {
    expect(scriptRules(`echo ${quote}hi${quote}`)).toEqual(["npm-script-portability"]);
  });

  it("違規回報 script 所在的行", () => {
    const [violation] = checkNpmScripts("package.json", packageWith("rm -rf dist"));
    expect(violation?.line).toBe(3);
  });

  it("一般指令與雙引號不誤判", () => {
    expect(scriptRules('npm run lint && npm run test -- --reporter="dot"')).toEqual([]);
    expect(scriptRules("node tools/install-hooks.mjs")).toEqual([]);
    expect(scriptRules("vitest run tools/repo-checks")).toEqual([]);
  });

  it("沒有 scripts 的 package.json 不誤判", () => {
    expect(checkNpmScripts("package.json", "{}")).toEqual([]);
  });
});

describe("git hook 檔案", () => {
  it("shebang 不對被擋", () => {
    expect(checkHookFile(".githooks/pre-commit", "#!/bin/bash\nexit 0\n").map((violation) => violation.rule)).toEqual(["hook-shebang"]);
    expect(checkHookFile(".githooks/pre-commit", "exit 0\n").map((violation) => violation.rule)).toEqual(["hook-shebang"]);
  });

  it("含 CR 被擋", () => {
    const content = "#!/bin/sh\r\nexit 0\r\n";
    expect(checkHookFile(".githooks/pre-push", content).map((violation) => violation.rule)).toEqual(["hook-line-ending"]);
  });

  it("正確的 hook 不誤判，其他目錄的檔案不檢查", () => {
    expect(checkHookFile(".githooks/pre-commit", "#!/bin/sh\nnpm run --silent check:fast\n")).toEqual([]);
    expect(checkHookFile("tools/run.sh", "echo hi\r\n")).toEqual([]);
  });
});

describe("git hook 的執行權限", () => {
  const sha = "e69de29bb2d1d6434b8b29ae775ad8c2e48c5391";

  it("模式不是 100755 被擋", () => {
    const output = `100644 ${sha} 0\t.githooks/pre-commit\n100755 ${sha} 0\t.githooks/pre-push\n`;
    const violations = checkHookModes(output);
    expect(violations.map((violation) => violation.rule)).toEqual(["hook-mode"]);
    expect(violations[0]?.file).toBe(".githooks/pre-commit");
  });

  it("都是 100755 或沒有追蹤的檔不誤判", () => {
    expect(checkHookModes(`100755 ${sha} 0\t.githooks/pre-commit\n100755 ${sha} 0\t.githooks/pre-push\n`)).toEqual([]);
    expect(checkHookModes("")).toEqual([]);
  });
});

describe("真正的 repo", () => {
  it("沒有只差大小寫的路徑", () => {
    expect(checkCaseCollisions(listTrackedFiles().map((file) => file.path))).toEqual([]);
  });

  it("每個 package.json 的 scripts 都能跨平台", () => {
    const violations = listTrackedFiles()
      .filter((file) => file.path.split("/").pop() === "package.json" && file.content !== null)
      .flatMap((file) => checkNpmScripts(file.path, file.content ?? ""));
    expect(violations).toEqual([]);
  });

  it(".githooks 底下的檔案符合規則", () => {
    const violations = listTrackedFiles().flatMap((file) =>
      file.content === null ? [] : checkHookFile(file.path, file.content),
    );
    expect(violations).toEqual([]);
  });

  it(".githooks 底下已追蹤的檔案在 git 裡有執行權限", () => {
    const output = runGit(["ls-files", "-s", "--", ".githooks"], repoRoot);
    expect(checkHookModes(output)).toEqual([]);
  });
});
