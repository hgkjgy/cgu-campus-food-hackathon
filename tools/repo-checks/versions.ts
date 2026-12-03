import type { Violation } from "./tracked-files";

type Json = Record<string, unknown>;

const dependencySections = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];
const foreignLockfiles = new Set(["npm-shrinkwrap.json", "yarn.lock", "pnpm-lock.yaml", "bun.lock", "bun.lockb"]);
const exactVersion = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

function asObject(value: unknown): Json {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? Object.fromEntries(Object.entries(value)) : {};
}

function parseObject(content: string): Json {
  return asObject(JSON.parse(content));
}

function lineOf(content: string, needle: string): number {
  return Math.max(content.split(/\r?\n/).findIndex((text) => text.includes(needle)), 0) + 1;
}

// 所有相依欄位攤平成「套件名 → 版本」；同名套件出現在不同欄位時各保留一筆
function listDependencies(packageJson: Json, sections: string[] = dependencySections): [string, unknown][] {
  return sections.flatMap((section) => Object.entries(asObject(packageJson[section])));
}

export function checkExactVersions(packageJsonContent: string): Violation[] {
  const violations: Violation[] = [];
  for (const section of dependencySections) {
    for (const [name, version] of Object.entries(asObject(parseObject(packageJsonContent)[section]))) {
      if (typeof version === "string" && exactVersion.test(version)) continue;
      violations.push({
        rule: "exact-version",
        file: "package.json",
        line: lineOf(packageJsonContent, `"${name}"`),
        message: `${section} 的「${name}」版本是 ${JSON.stringify(version)}，不是精確版本（主.次.修）：範圍版本會讓每個人裝到不同的版本。請改成精確版本。`,
      });
    }
  }
  return violations;
}

export function checkNpmrc(content: string): Violation[] {
  const settings = new Map<string, string>();
  for (const raw of content.split(/\r?\n/)) {
    const text = raw.trim();
    if (text.startsWith("#") || text.startsWith(";")) continue;
    if (text.startsWith("[")) break; // 區段標頭之後的鍵，npm 不當成全域設定
    const match = /^([^=\s]+)\s*=\s*(.*)$/.exec(text);
    if (match === null) continue;
    settings.set(match[1] ?? "", (match[2] ?? "").trim());
  }
  return ["engine-strict", "save-exact"]
    .filter((key) => settings.get(key) !== "true")
    .map((key) => ({
      rule: "npmrc",
      file: ".npmrc",
      line: 1,
      message: `.npmrc 必須有 ${key}=true（沒寫、被註解掉或不是 true 都不算）：它讓版本不符被擋下、安裝時鎖定精確版本。`,
    }));
}

export function checkNodeVersion(packageJsonContent: string, nvmrc: string): Violation[] {
  const engines = asObject(parseObject(packageJsonContent).engines);
  const violations: Violation[] = [];
  const report = (message: string) =>
    violations.push({ rule: "node-version", file: "package.json", line: lineOf(packageJsonContent, '"engines"'), message });

  const match = typeof engines.node === "string" ? /^(\d+)\.x$/.exec(engines.node) : null;
  if (match === null) {
    report(`engines.node 必須寫成「<主版本>.x」，現在是 ${JSON.stringify(engines.node)}。`);
  } else {
    const nvmrcMajor = nvmrc.trim().replace(/^v/, "").split(".")[0];
    if (nvmrcMajor !== match[1]) {
      report(`engines.node（${match[1]}.x）與 .nvmrc（${nvmrc.trim()}）的 Node 主版本不同：CI 與本機會跑在不同版本。`);
    }
  }
  if (typeof engines.npm !== "string") report("engines.npm 必須存在，才能鎖住 npm 的版本。");
  return violations;
}

export function checkLockfiles(paths: string[]): Violation[] {
  const violations: Violation[] = paths
    .filter((path) => foreignLockfiles.has(path.split("/").pop() ?? ""))
    .map((path) => ({
      rule: "lockfile",
      file: path,
      line: 1,
      message: `${path} 是別的套件管理工具的 lock 檔：本專案只用 npm，唯一的 lock 檔是根目錄的 package-lock.json。請刪掉它。`,
    }));
  if (!paths.includes("package-lock.json")) {
    violations.push({
      rule: "lockfile",
      file: "package-lock.json",
      line: 1,
      message: "根目錄沒有 package-lock.json：沒有 lock 檔，每個人會裝到不同的版本。請執行 npm install 產生並提交它。",
    });
  }
  return violations;
}

export function checkLockSync(packageJsonContent: string, packageLockContent: string): Violation[] {
  const packageJson = parseObject(packageJsonContent);
  const packages = asObject(parseObject(packageLockContent).packages);
  const root = asObject(packages[""]);
  const violations: Violation[] = [];
  const report = (message: string) =>
    violations.push({
      rule: "lock-sync",
      file: "package-lock.json",
      line: 1,
      message: `${message}：package.json 與 package-lock.json 不同步。請執行 npm install 更新 lock 檔並一起提交。`,
    });

  for (const field of ["dependencies", "devDependencies", "engines"]) {
    if (JSON.stringify(sortedEntries(packageJson[field])) !== JSON.stringify(sortedEntries(root[field]))) {
      report(`lock 檔根項目的 ${field} 與 package.json 不同`);
    }
  }
  for (const [name, version] of listDependencies(packageJson, ["dependencies", "devDependencies"])) {
    const installed = asObject(packages[`node_modules/${name}`]).version;
    if (installed !== version) {
      report(`lock 檔裡 ${name} 的版本是 ${JSON.stringify(installed)}，package.json 寫的是 ${JSON.stringify(version)}`);
    }
  }
  return violations;
}

function sortedEntries(value: unknown): [string, unknown][] {
  return Object.entries(asObject(value)).sort(([a], [b]) => a.localeCompare(b));
}

export function checkVersionFamilies(packageJsonContent: string): Violation[] {
  const dependencies = listDependencies(parseObject(packageJsonContent));
  const families: [string, (name: string) => boolean][] = [
    ["Next.js（next 與 @next/*）", (name) => name === "next" || name.startsWith("@next/")],
    ["React（react 與 react-dom）", (name) => name === "react" || name === "react-dom"],
  ];
  const violations: Violation[] = [];
  for (const [label, belongs] of families) {
    const members = dependencies.filter(([name]) => belongs(name));
    if (new Set(members.map(([, version]) => version)).size < 2) continue;
    violations.push({
      rule: "version-family",
      file: "package.json",
      line: lineOf(packageJsonContent, `"${members[0]?.[0] ?? ""}"`),
      message: `${label} 的版本必須一致，現在是 ${members.map(([name, version]) => `${name}@${String(version)}`).join("、")}。`,
    });
  }
  return violations;
}

export function checkCiNodeVersion(path: string, workflowText: string): Violation[] {
  const violations: Violation[] = [];
  const report = (line: number, message: string) => violations.push({ rule: "ci-node-version", file: path, line, message });
  let setupNodeLine = 0;
  let hasVersionFile = false;
  workflowText.split(/\r?\n/).forEach((text, index) => {
    if (text.trim().startsWith("#")) return;
    const line = index + 1;
    if (/["']?node-version["']?\s*:/.test(text)) {
      report(line, "workflow 不可寫死 node-version：Node 版本只能來自 .nvmrc，請改用「node-version-file: .nvmrc」。");
    }
    const versionFile = /["']?node-version-file["']?\s*:\s*(.*)$/.exec(text);
    if (versionFile !== null) {
      hasVersionFile = true;
      const value = (versionFile[1] ?? "").replace(/\s+#.*$/, "").trim().replace(/^(["'])(.*)\1$/, "$2").trim();
      if (value !== ".nvmrc") {
        report(line, `node-version-file 必須是 .nvmrc，現在是 ${JSON.stringify(value)}：Node 版本只能來自 .nvmrc。`);
      }
    }
    if (setupNodeLine === 0 && /\buses\s*:\s*["']?actions\/setup-node\b/.test(text)) setupNodeLine = line;
  });
  if (setupNodeLine > 0 && !hasVersionFile) {
    report(setupNodeLine, "workflow 用了 actions/setup-node 卻沒有 node-version-file：會用預設的 Node 版本。請加上「node-version-file: .nvmrc」。");
  }
  return violations;
}

export function checkWorkflowScripts(path: string, workflowText: string, paths: string[]): Violation[] {
  const violations: Violation[] = [];
  workflowText.split(/\r?\n/).forEach((text, index) => {
    if (text.trim().startsWith("#")) return;
    const script = /\brun\s*:\s*node\s+["']?(\.?\/?[^\s"']+)/.exec(text)?.[1];
    if (script === undefined) return;
    const normalized = script.replace(/^\.\//, "");
    if (paths.includes(normalized)) return;
    violations.push({
      rule: "workflow-script",
      file: path,
      line: index + 1,
      message: `workflow 呼叫了不存在的腳本 ${normalized}：腳本被刪了就要一起改 workflow，workflow 要用腳本就要先加上它。`,
    });
  });
  return violations;
}

export function checkSinglePackage(paths: string[]): Violation[] {
  return paths
    .filter((path) => path.includes("/") && ["package.json", "package-lock.json"].includes(path.split("/").pop() ?? ""))
    .map((path) => ({
      rule: "single-package",
      file: path,
      line: 1,
      message: `${path}：這個專案只有根目錄一份 package.json，相依一律在根目錄用 npm install 加（子目錄不吃根目錄的 .npmrc，會寫入範圍版本）。請刪掉它。`,
    }));
}
