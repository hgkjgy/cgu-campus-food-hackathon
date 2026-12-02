import { posix } from "node:path";
import type { Violation } from "./tracked-files";

const linkPattern = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
const externalPattern = /^(?:https?:|mailto:)/i;

// 以檔案清單判斷存在與否：區分大小寫（macOS 與 Linux CI 才一致），目錄由檔案路徑推出來
export function pathExistsIn(paths: string[]): (target: string) => boolean {
  const known = new Set<string>(["."]);
  for (const path of paths) {
    known.add(path);
    for (let dir = posix.dirname(path); dir !== "."; dir = posix.dirname(dir)) known.add(dir);
  }
  return (target) => known.has(target);
}

// exists 收到相對於專案根目錄的路徑；跳出專案根目錄的連結一律視為不存在
export function checkLinks(path: string, content: string, exists: (target: string) => boolean): Violation[] {
  if (!path.endsWith(".md")) return [];
  const violations: Violation[] = [];
  let inFence = false;

  content.split(/\r?\n/).forEach((text, index) => {
    if (/^\s*(?:```|~~~)/.test(text)) {
      inFence = !inFence;
      return;
    }
    if (inFence) return;
    const withoutCode = text.replace(/`[^`]*`/g, "");
    for (const match of withoutCode.matchAll(linkPattern)) {
      const target = resolveTarget(path, match[1] ?? "");
      if (target !== null && (escapesRoot(target) || !exists(target))) {
        violations.push({
          rule: "broken-link",
          file: path,
          line: index + 1,
          message: `連結指到不存在的檔案：${match[1]}。請修正路徑，或把檔案補上。`,
        });
      }
    }
  });

  return violations;
}

function resolveTarget(path: string, raw: string): string | null {
  if (raw.startsWith("#") || externalPattern.test(raw)) return null;
  const withoutAnchor = raw.split("#")[0] ?? "";
  if (withoutAnchor === "") return null;
  const decoded = safeDecode(withoutAnchor);
  const resolved = decoded.startsWith("/") ? posix.normalize(decoded.slice(1)) : posix.join(posix.dirname(path), decoded);
  return resolved.length > 1 ? resolved.replace(/\/+$/, "") : resolved;
}

function escapesRoot(target: string): boolean {
  return target === ".." || target.startsWith("../");
}

function safeDecode(value: string): string {
  try {
    return decodeURI(value);
  } catch {
    return value;
  }
}
