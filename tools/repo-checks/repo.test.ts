import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkDesignTokens, legacyStyleFiles } from "./design-tokens";
import { checkHygiene } from "./hygiene";
import { checkLinks, pathExistsIn } from "./links";
import { checkTestSlots, checkTypescriptOnly } from "./test-slot";
import { listTrackedFiles, runGit } from "./tracked-files";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "repo-checks-"));
  tempDirs.push(dir);
  return dir;
}

// 在暫存目錄建出一個臨時 repo：一個已追蹤檔、一個未追蹤檔、一個被忽略的檔、
// 一個已追蹤但工作區已刪除的檔，以及一個未追蹤的內嵌 repo
function buildFixtureRepo(): string {
  const root = makeTempDir();
  const git = (...args: string[]) => runGit(["-c", "user.name=test", "-c", "user.email=test@example.com", ...args], root);
  git("init");
  writeFileSync(join(root, ".gitignore"), "ignored.txt\n");
  writeFileSync(join(root, "tracked.txt"), "tracked");
  writeFileSync(join(root, "deleted.txt"), "deleted");
  git("add", ".gitignore", "tracked.txt", "deleted.txt");
  git("commit", "-m", "init");
  unlinkSync(join(root, "deleted.txt"));
  writeFileSync(join(root, "untracked.txt"), "untracked");
  writeFileSync(join(root, "ignored.txt"), "ignored");
  mkdirSync(join(root, "nested"));
  runGit(["init"], join(root, "nested"));
  writeFileSync(join(root, "nested", "inner.txt"), "inner");
  return root;
}

function expectFixtureListing(root: string) {
  const paths = listTrackedFiles(root).map((file) => file.path);
  expect(paths).toContain("tracked.txt");
  expect(paths).toContain("untracked.txt");
  expect(paths).not.toContain("ignored.txt");
  expect(paths).not.toContain("deleted.txt");
  expect(paths.filter((path) => path.startsWith("nested"))).toEqual([]);
}

afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

describe("listTrackedFiles", () => {
  let root = "";

  beforeAll(() => {
    root = buildFixtureRepo();
  });

  it("列出已追蹤與未追蹤未忽略的檔；略過被忽略、已刪除與目錄項目", () => {
    expectFixtureListing(root);
  });
});

describe("git hook 匯出的環境變數", () => {
  const names = ["GIT_DIR", "GIT_INDEX_FILE"] as const;

  it("不會把臨時 repo 的操作導到別的 repo", () => {
    // 誘餌一定是暫存目錄裡另外 init 的空 repo，絕不指到專案本身
    const decoy = makeTempDir();
    runGit(["init"], decoy);
    const saved = names.map((name) => process.env[name]);
    let root: string;
    try {
      process.env.GIT_DIR = join(decoy, ".git");
      process.env.GIT_INDEX_FILE = join(decoy, ".git", "index");
      root = buildFixtureRepo();
      expectFixtureListing(root);
    } finally {
      names.forEach((name, i) => {
        const value = saved[i];
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      });
    }
    expect(runGit(["rev-list", "--all", "--count"], decoy).trim()).toBe("0");
    expect(runGit(["ls-files", "--cached"], decoy)).toBe("");
    expect(runGit(["ls-files", "--cached"], root)).toContain("tracked.txt");
  });
});

describe("真正的 repo", () => {
  const files = listTrackedFiles();
  const paths = files.map((file) => file.path);

  it("有掃到檔案，而且讀得到內容", () => {
    const agents = files.find((file) => file.path === "AGENTS.md");
    expect(agents?.content).not.toBeNull();
    expect(agents?.content).toContain("# 專案開發指引");
    expect(files.find((file) => file.path === "package-lock.json")?.content).toBeNull();
  });

  it("連同尚未 git add 的新檔一起掃", () => {
    expect(paths).toContain("tools/repo-checks/repo.test.ts");
  });

  it("沒有金鑰、本機檔、個人絕對路徑與衝突標記", () => {
    expect(files.flatMap((file) => checkHygiene(file.path, file.content))).toEqual([]);
  });

  it("Markdown 相對連結都指到存在的檔案", () => {
    const exists = pathExistsIn(paths);
    expect(files.flatMap((file) => (file.content === null ? [] : checkLinks(file.path, file.content, exists)))).toEqual([]);
  });

  it("CSS 只在 token 檔定義設計變數，新檔不寫死色碼與字型", () => {
    expect(files.flatMap((file) => (file.content === null ? [] : checkDesignTokens(file.path, file.content)))).toEqual([]);
  });

  it("舊檔清單裡的檔都還在", () => {
    for (const path of legacyStyleFiles) expect(paths).toContain(path);
  });

  it("後端功能都有測試，原始碼都是 TypeScript", () => {
    expect([...checkTestSlots(paths), ...checkTypescriptOnly(paths)]).toEqual([]);
  });
});
