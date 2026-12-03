import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { afterAll, describe, expect, it } from "vitest";
import { repoRoot } from "../repo-checks/tracked-files";
import { decidePush } from "./push-decision.mjs";

const sha = "1111111111111111111111111111111111111111";
const zeros40 = "0".repeat(40);
const zeros64 = "0".repeat(64);

const line = (remoteRef: string, localSha = sha) => `refs/heads/local ${localSha} ${remoteRef} ${sha}`;
const stdin = (...lines: string[]) => `${lines.join("\n")}\n`;

describe("decidePush：擋下直推 main", () => {
  it("單行推 refs/heads/main 被擋", () => {
    expect(decidePush(stdin(line("refs/heads/main")))).toBe("block");
  });

  it("多行中任一行是 main 都被擋", () => {
    expect(decidePush(stdin(line("refs/heads/feature/a"), line("refs/heads/main")))).toBe("block");
    expect(decidePush(stdin(line("refs/heads/main"), line("refs/heads/feature/a")))).toBe("block");
  });

  it("刪除 main 也被擋", () => {
    expect(decidePush(stdin(line("refs/heads/main", zeros40)))).toBe("block");
    expect(decidePush(stdin(line("refs/heads/main", zeros64)))).toBe("block");
  });

  it("名稱只是長得像 main 的分支不被擋", () => {
    expect(decidePush(stdin(line("refs/heads/main2")))).toBe("check");
    expect(decidePush(stdin(line("refs/heads/feature/main")))).toBe("check");
  });
});

describe("decidePush：要跑完整檢查", () => {
  it("一行功能分支要檢查", () => {
    expect(decidePush(stdin(line("refs/heads/feat/a-vendor")))).toBe("check");
  });

  it("tag 加功能分支要檢查", () => {
    expect(decidePush(stdin(line("refs/tags/v1"), line("refs/heads/feat/a-vendor")))).toBe("check");
  });

  it("行尾帶 CR 仍要檢查，推 main 仍被擋", () => {
    expect(decidePush(`${line("refs/heads/feat/a-vendor")}\r\n`)).toBe("check");
    expect(decidePush(`${line("refs/heads/main")}\r\n`)).toBe("block");
  });

  it("夾雜空行不影響結果", () => {
    expect(decidePush(`\n${line("refs/heads/feat/a-vendor")}\n\n`)).toBe("check");
  });

  it("最後一行沒有換行也照常判斷", () => {
    expect(decidePush(line("refs/heads/main"))).toBe("block");
    expect(decidePush(line("refs/heads/feat/a-vendor"))).toBe("check");
    expect(decidePush(`${line("refs/heads/feat/a-vendor")}\n${line("refs/heads/main")}`)).toBe("block");
  });
});

describe("decidePush：只用空白與 tab 切欄位", () => {
  it.each([
    ["全形空白 U+3000", "　"],
    ["不換行空白 U+00A0", " "],
  ])("local ref 含%s，推 main 仍被擋", (_name, space) => {
    expect(decidePush(stdin(`refs/heads/a${space}b ${sha} refs/heads/main ${sha}`))).toBe("block");
  });

  it("欄位之間用 tab 也能切開", () => {
    expect(decidePush(`refs/heads/local\t${sha}\trefs/heads/main\t${sha}\n`)).toBe("block");
  });
});

describe("decidePush：不必檢查", () => {
  it("只有 tag 不檢查", () => {
    expect(decidePush(stdin(line("refs/tags/v1")))).toBe("skip");
    expect(decidePush(stdin(line("refs/tags/v1"), line("refs/tags/v2")))).toBe("skip");
  });

  it("只有刪除功能分支不檢查（40 個 0 與 64 個 0）", () => {
    expect(decidePush(stdin(line("refs/heads/feat/a-vendor", zeros40)))).toBe("skip");
    expect(decidePush(stdin(line("refs/heads/feat/a-vendor", zeros64)))).toBe("skip");
  });

  it("空輸入不檢查", () => {
    expect(decidePush("")).toBe("skip");
    expect(decidePush("\n\r\n")).toBe("skip");
  });
});

describe("pre-push 入口", () => {
  const entry = join(repoRoot, "tools", "hooks", "pre-push.mjs");
  // 在沒有 package.json 的空目錄執行：入口若誤走到 "check" 路徑，npm 會立刻失敗，而不是遞迴跑整套檢查
  const emptyDir = mkdtempSync(join(tmpdir(), "pre-push-"));
  const run = (input: string) => spawnSync(process.execPath, [entry], { cwd: emptyDir, input, encoding: "utf8" });

  afterAll(() => rmSync(emptyDir, { recursive: true, force: true }));

  it("推 main 離開碼 1，標準錯誤說明原因", () => {
    const result = run(stdin(line("refs/heads/main")));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("不可以直接推到 main");
  });

  it("只有 tag 離開碼 0", () => {
    expect(run(stdin(line("refs/tags/v1"))).status).toBe(0);
  });

  it("空輸入離開碼 0", () => {
    expect(run("").status).toBe(0);
  });
});

describe("pre-push 入口的 check 路徑", () => {
  const entry = join(repoRoot, "tools", "hooks", "pre-push.mjs");
  const dirs: string[] = [];

  afterAll(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  });

  // 暫存目錄裡只有一份最小的 package.json：check script 以指定的離開碼結束，絕不會跑到專案本身的檢查
  function runWithCheckExit(code: number) {
    const dir = mkdtempSync(join(tmpdir(), "pre-push-check-"));
    dirs.push(dir);
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "tmp-check", version: "0.0.0", scripts: { check: "node exit.mjs" } }));
    writeFileSync(join(dir, "exit.mjs"), `process.exit(${code});\n`);
    return spawnSync(process.execPath, [entry], { cwd: dir, input: stdin(line("refs/heads/feat/a-vendor")), encoding: "utf8", timeout: 60_000 });
  }

  it("check 失敗時入口離開碼不是 0", () => {
    const result = runWithCheckExit(3);
    expect(result.status).not.toBeNull();
    expect(result.status).not.toBe(0);
  }, 90_000);

  it("npm 啟動不了（沒有離開碼）時也當成失敗", () => {
    const dir = mkdtempSync(join(tmpdir(), "pre-push-nopath-"));
    dirs.push(dir);
    // PATH 只指向空目錄，npm 找不到；Windows 的環境變數名稱不分大小寫，先全部拿掉再設
    const env = { ...process.env };
    for (const name of Object.keys(env)) {
      if (name.toUpperCase() === "PATH") delete env[name];
    }
    env.PATH = dir;
    const result = spawnSync(process.execPath, [entry], {
      cwd: dir,
      env,
      input: stdin(line("refs/heads/feat/a-vendor")),
      encoding: "utf8",
      timeout: 60_000,
    });
    expect(result.status).not.toBeNull();
    expect(result.status).not.toBe(0);
  }, 90_000);

  it("check 成功時入口離開碼 0", () => {
    expect(runWithCheckExit(0).status).toBe(0);
  }, 90_000);
});

describe(".githooks/pre-push", () => {
  const hook = readFileSync(join(repoRoot, ".githooks", "pre-push"), "utf8");
  const commands = hook
    .split("\n")
    .map((text) => text.replace(/\r$/, "").trim())
    .filter((text) => text !== "" && !text.startsWith("#"));

  it("最後一行就是交給 Node 入口", () => {
    expect(commands.at(-1)).toBe("exec node tools/hooks/pre-push.mjs");
  });

  it("沒有任何一行自己跑 npm 或放行", () => {
    for (const command of commands) {
      expect(command).not.toContain("npm run");
      expect(command).not.toContain("exit 0");
      expect(command).not.toContain("|| true");
    }
  });

  it("找不到 node 時先擋下", () => {
    expect(hook).toContain("command -v node");
  });
});
