import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import process from "node:process";
import { fileURLToPath, URL } from "node:url";

// npm 的 prepare 會呼叫這支。任何情況都以離開碼 0 結束，不可以讓 npm install 失敗。
const hooksPath = ".githooks";

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
}

function install() {
  if (process.env.CI) return;
  // 只替這個專案自己的 repo 裝 hook：不在 git 工作樹，或工作樹是外層的 repo，都靜靜結束
  let toplevel;
  try {
    toplevel = git("rev-parse", "--show-toplevel");
  } catch {
    return;
  }
  const projectRoot = realpathSync(fileURLToPath(new URL("..", import.meta.url)));
  if (realpathSync(toplevel) !== projectRoot) return;

  let current = "";
  try {
    current = git("config", "--get", "core.hooksPath");
  } catch {
    // 沒設定時 git config --get 會以非 0 結束，視為空
  }
  if (current === hooksPath) return;
  if (current !== "") {
    process.stdout.write(`core.hooksPath 已設為 ${current}，不覆蓋。要使用專案的 hook 請執行：git config core.hooksPath ${hooksPath}\n`);
    return;
  }
  git("config", "core.hooksPath", hooksPath);
  process.stdout.write(`已設定 core.hooksPath 為 ${hooksPath}\n`);
}

try {
  install();
} catch (error) {
  const reason = error instanceof Error ? error.message : String(error);
  process.stderr.write(`略過安裝 git hook：${reason}\n`);
}
