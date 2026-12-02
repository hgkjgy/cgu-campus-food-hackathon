import { execFileSync } from "node:child_process";import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export type Violation = {
  rule: string;
  file: string;
  line: number;
  message: string;
};

export type TrackedFile = {
  path: string;
  // 二進位檔與 package-lock.json 不掃內容，這裡是 null
  content: string | null;
};

export const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

const unscannedNames = new Set(["package-lock.json"]);

// git 觸發 hook 時會匯出這些變數；帶著它們跑 git 會操作到外層的 repo 而不是 cwd
const gitEnvToClear = [
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_INDEX_FILE",
  "GIT_OBJECT_DIRECTORY",
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_COMMON_DIR",
  "GIT_NAMESPACE",
  "GIT_PREFIX",
];

// 這個資料夾裡所有 git 子行程的唯一入口：先清掉會改變 git 目標的環境變數
export function runGit(args: string[], cwd: string): string {
  const env = { ...process.env };
  for (const name of gitEnvToClear) delete env[name];
  return execFileSync("git", args, {
    cwd,
    env,
    encoding: "utf8",
    stdio: "pipe",
    maxBuffer: 64 * 1024 * 1024,
  });
}

// 已追蹤，加上未追蹤且未被忽略的檔案：新檔在 git add 之前就會被掃到。工作區已刪的檔案略過。
export function listTrackedFiles(root: string = repoRoot): TrackedFile[] {
  const output = runGit(["ls-files", "-z", "--cached", "--others", "--exclude-standard"], root);
  const paths = new Set(output.split("\0").filter((path) => path !== ""));
  return [...paths]
    .filter((path) => isFile(join(root, path)))
    .map((path) => ({ path, content: readText(root, path) }));
}

// 已刪的檔案與目錄項目（例如未追蹤的內嵌 repo）都不是可掃的檔案
function isFile(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

function readText(root: string, path: string): string | null {
  const name = path.split("/").pop() ?? path;
  if (unscannedNames.has(name)) return null;
  const buffer = readFileSync(join(root, path));
  if (buffer.includes(0)) return null;
  return buffer.toString("utf8");
}
