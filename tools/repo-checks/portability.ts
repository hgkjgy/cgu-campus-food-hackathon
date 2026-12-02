import type { Violation } from "./tracked-files";

// 這些指令在 Windows 的 cmd 或 PowerShell 沒有同名的行為
const nonPortableCommand = /^(?:rm|cp|mv|mkdir -p|export|cat|touch)(?:\s|$)/;
const inlineEnv = /^[A-Za-z_][A-Za-z0-9_]*=\S*\s+\S/;

// 含目錄層：a/File.ts 與 a/file.ts 衝突，A/x.ts 與 a/y.ts 也衝突
export function checkCaseCollisions(paths: string[]): Violation[] {
  const spellings = new Map<string, Set<string>>();
  for (const path of paths) {
    const parts = path.split("/");
    parts.forEach((_part, index) => {
      const prefix = parts.slice(0, index + 1).join("/");
      const key = prefix.toLowerCase();
      spellings.set(key, (spellings.get(key) ?? new Set()).add(prefix));
    });
  }
  const violations: Violation[] = [];
  for (const names of spellings.values()) {
    if (names.size < 2) continue;
    const [first = ""] = [...names].sort();
    violations.push({
      rule: "case-collision",
      file: first,
      line: 1,
      message: `路徑只差大小寫（${[...names].sort().join("、")}）：Windows 與 macOS 會當成同一個檔，請改成不同的名稱。`,
    });
  }
  return violations;
}

export function checkNpmScripts(path: string, content: string): Violation[] {
  const scripts = readScripts(content);
  const lines = content.split(/\r?\n/);
  const violations: Violation[] = [];

  for (const [name, command] of Object.entries(scripts)) {
    const line = Math.max(lines.findIndex((text) => text.includes(`"${name}"`)), 0) + 1;
    const report = (reason: string) =>
      violations.push({
        rule: "npm-script-portability",
        file: path,
        line,
        message: `npm script「${name}」${reason}：隊伍有人用 Windows，請改用 Node 腳本或 npm 套件。`,
      });

    if (command.includes("'")) report("含單引號（cmd 不認得）");
    for (const segment of command.split(/[;&|]/).map((text) => text.trim())) {
      if (nonPortableCommand.test(segment)) report(`使用不能跨平台的指令「${segment}」`);
      if (inlineEnv.test(segment)) report(`使用行內環境變數「${segment}」`);
    }
  }
  return violations;
}

function readScripts(content: string): Record<string, string> {
  const parsed: unknown = JSON.parse(content);
  if (typeof parsed !== "object" || parsed === null || !("scripts" in parsed)) return {};
  const scripts = parsed.scripts;
  if (typeof scripts !== "object" || scripts === null) return {};
  return Object.fromEntries(Object.entries(scripts).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

// 輸入是 `git ls-files -s -- .githooks` 的輸出：每行「<模式> <sha> <階段>\t<路徑>」。尚未追蹤的檔不在輸出裡，所以不檢查。
export function checkHookModes(lsFilesStage: string): Violation[] {
  const violations: Violation[] = [];
  for (const line of lsFilesStage.split("\n")) {
    const match = /^(\d{6}) \S+ \d\t(.+)$/.exec(line);
    if (match === null) continue;
    const [, mode = "", path = ""] = match;
    if (!path.startsWith(".githooks/") || mode === "100755") continue;
    violations.push({
      rule: "hook-mode",
      file: path,
      line: 1,
      message: `git hook 在 git 裡的模式是 ${mode}，必須是 100755：沒有執行權限的 hook 會被 git 略過。請執行 git update-index --chmod=+x ${path}。`,
    });
  }
  return violations;
}

export function checkHookFile(path: string, content: string): Violation[] {
  if (!path.startsWith(".githooks/")) return [];
  const violations: Violation[] = [];
  if (content.split("\n")[0]?.replace(/\r$/, "") !== "#!/bin/sh") {
    violations.push({
      rule: "hook-shebang",
      file: path,
      line: 1,
      message: "git hook 第一行必須是 #!/bin/sh：Windows 的 Git 用內建的 sh 執行 hook。",
    });
  }
  const crLine = content.split("\n").findIndex((text) => text.includes("\r"));
  if (crLine !== -1) {
    violations.push({
      rule: "hook-line-ending",
      file: path,
      line: crLine + 1,
      message: "git hook 不可含 CR（CRLF 換行）：sh 會把 CR 當成指令的一部分而執行失敗。請改存成 LF。",
    });
  }
  return violations;
}
