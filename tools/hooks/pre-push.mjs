import { spawnSync } from "node:child_process";
import process from "node:process";
import { decidePush } from "./push-decision.mjs";

// git 在 pre-push 把要推的 ref 從標準輸入餵進來
async function readStdin() {
  process.stdin.setEncoding("utf8");
  let text = "";
  for await (const chunk of process.stdin) text += chunk;
  return text;
}

function runCheck() {
  // Windows 上 npm 是 npm.cmd，要經過 shell 才執行得了，所以傳單一指令字串（同時傳參數陣列與 shell 會觸發 DEP0190）；指令是固定的，沒有外部輸入
  const result =
    process.platform === "win32"
      ? spawnSync("npm run --silent check", { stdio: "inherit", shell: true })
      : spawnSync("npm", ["run", "--silent", "check"], { stdio: "inherit" });
  return result.status ?? 1;
}

const decision = decidePush(await readStdin());
if (decision === "block") {
  process.stderr.write("不可以直接推到 main：請開一個功能分支，推上去後用 Pull Request 合併。\n");
  process.exitCode = 1;
} else if (decision === "check") {
  process.exitCode = runCheck();
}
