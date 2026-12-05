import type { Violation } from "./tracked-files";

export const tokensFile = "frontend/src/shared/tokens.css";

// 色碼與字型尚未收斂的舊檔：只能減少，不能增加
export const legacyStyleFiles: readonly string[] = [
  "app/globals.css",
  "app/student/trucks/[slug]/profile.css",
  "frontend/src/features/student/student-orders.css",
  "frontend/src/features/student/student-preview.css",
];

const colorPattern = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![0-9a-z])|(?<![\w-])(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb|color)\(/gi;
const fontKeywords = new Set(["inherit", "initial", "unset", "revert", "revert-layer"]);

export function checkDesignTokens(path: string, content: string): Violation[] {
  if (!path.endsWith(".css") || path === tokensFile) return [];
  const checkRaw = !legacyStyleFiles.includes(path);
  const masked = maskIgnored(content);
  const violations: Violation[] = [];
  const add = (rule: string, offset: number, message: string) =>
    violations.push({ rule, file: path, line: lineAt(masked, offset), message });

  for (const declaration of declarationsOf(masked)) {
    if (declaration.name.startsWith("--")) {
      add(
        "token-definition",
        declaration.offset,
        `不可在 token 檔以外定義自訂屬性：${declaration.name}。請把設計變數加在 ${tokensFile}。`,
      );
      continue;
    }
    if (!checkRaw) continue;
    for (const match of declaration.value.matchAll(colorPattern)) {
      add(
        "raw-color",
        declaration.valueOffset + (match.index ?? 0),
        `不可寫死顏色：${match[0]}。請改用 ${tokensFile} 的變數，沒有合適的就先加在那個檔。`,
      );
    }
    if (declaration.name.toLowerCase() === "font-family" && !declaration.inFontFace && !isTokenFont(declaration.value)) {
      add("raw-font", declaration.offset, `不可寫死字型。請改用 ${tokensFile} 的字型變數，沒有合適的就先加在那個檔。`);
    }
  }

  return violations;
}

function isTokenFont(value: string): boolean {
  const bare = value.replace(/!\s*important\s*$/i, "").trim().toLowerCase();
  return bare.includes("var(") || fontKeywords.has(bare);
}

function lineAt(text: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < offset; i++) if (text[i] === "\n") line++;
  return line;
}

// 把註解、引號字串的內容與 url(...) 的內容換成空白（換行保留，行號才會對）
function maskIgnored(css: string): string {
  const blank = (text: string) => text.replace(/[^\r\n]/g, " ");
  let out = "";
  let i = 0;
  while (i < css.length) {
    const rest = css.slice(i);
    const char = css[i] ?? "";
    if (rest.startsWith("/*")) {
      const end = css.indexOf("*/", i + 2);
      const stop = end === -1 ? css.length : end + 2;
      out += blank(css.slice(i, stop));
      i = stop;
    } else if (char === '"' || char === "'") {
      const stop = stringEnd(css, i);
      const closed = css[stop - 1] === char && stop - 1 > i;
      out += char + blank(css.slice(i + 1, closed ? stop - 1 : stop)) + (closed ? char : "");
      i = stop;
    } else if (/^url\(\s*[^\s"')]/i.test(rest)) {
      const end = css.indexOf(")", i);
      const stop = end === -1 ? css.length : end;
      out += css.slice(i, i + 4) + blank(css.slice(i + 4, stop));
      i = stop;
    } else {
      out += char;
      i++;
    }
  }
  return out;
}

// 回傳字串結束後一個字元的位置；遇到換行就視為字串結束
function stringEnd(css: string, start: number): number {
  const quote = css[start];
  for (let i = start + 1; i < css.length; i++) {
    const char = css[i];
    if (char === "\\") i++;
    else if (char === quote) return i + 1;
    else if (char === "\n") return i;
  }
  return css.length;
}

type Declaration = { name: string; value: string; offset: number; valueOffset: number; inFontFace: boolean };

// 以 { } ; 切段：以 { 結尾的是選擇器或 at-rule，其餘是宣告
function declarationsOf(masked: string): Declaration[] {
  const declarations: Declaration[] = [];
  const blocks: boolean[] = []; // 每一層區塊是不是 @font-face
  let start = 0;
  const flush = (end: number) => {
    const match = /^(\s*)([^:\s{}]+)\s*:/.exec(masked.slice(start, end));
    if (match) {
      const valueOffset = start + match[0].length;
      declarations.push({
        name: match[2] ?? "",
        value: masked.slice(valueOffset, end),
        offset: start + (match[1]?.length ?? 0),
        valueOffset,
        inFontFace: blocks[blocks.length - 1] === true,
      });
    }
  };
  for (let i = 0; i < masked.length; i++) {
    const char = masked[i];
    if (char === "{") {
      blocks.push(/^\s*@font-face\b/i.test(masked.slice(start, i)));
      start = i + 1;
    } else if (char === ";" || char === "}") {
      flush(i);
      if (char === "}") blocks.pop();
      start = i + 1;
    }
  }
  flush(masked.length);
  return declarations;
}
