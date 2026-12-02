import type { Violation } from "./tracked-files";

const forbiddenNames: RegExp[] = [
  /^\.env$/,
  /^\.env\..+$/,
  /\.pem$/,
  /\.key$/,
  /\.db$/,
  /\.sqlite3?$/,
];

const secretPatterns: { name: string; pattern: RegExp }[] = [
  { name: "PEM 私鑰", pattern: /-----BEGIN (?:(?:RSA|EC|OPENSSH) )?PRIVATE KEY-----/ },
  { name: "AWS access key", pattern: /(?<![A-Z0-9])AKIA[0-9A-Z]{16}(?![A-Z0-9])/ },
  { name: "sk- 開頭的 API 金鑰", pattern: /(?<![A-Za-z0-9])sk-[A-Za-z0-9_-]{20,}/ },
  { name: "GitHub token", pattern: /ghp_[A-Za-z0-9]{36}/ },
  // 值（略過開頭的單雙引號後）以 $ 或 < 開頭是佔位（變數參照、<your-secret>），不算實際值
  // = 放進前瞻裡，這兩行原始碼才不會被自己的樣式命中
  { name: "AUTH_SECRET 實際值", pattern: /AUTH_SECRET(?==(?!["']?[$<])\S{8,})/ },
  { name: "AIR_API_KEY 實際值", pattern: /AIR_API_KEY(?==(?!["']?[$<])\S{8,})/ },
];

// 不含 /home/<名稱>/：React 路由與 Dockerfile 的 /home/app/ 太常見，誤判代價大於漏抓
const personalPaths: RegExp[] = [
  /(?<![A-Za-z0-9._~-])\/Users\/[^/\s]+\//,
  /(?<![A-Za-z0-9._~-])\/[A-Za-z]\/Users\/[^/\s]+\//,
  /[A-Za-z]:\\{1,2}Users\\{1,2}[^\\\s]+\\{1,2}/i,
];

const leadingMarker = /^<{7}(?:\s|$)/;
const trailingMarker = /^>{7}(?:\s|$)/;

export function checkFileName(path: string): Violation[] {
  const name = path.split("/").pop() ?? path;
  if (name === ".env.example") return [];
  if (!forbiddenNames.some((pattern) => pattern.test(name))) return [];
  return [
    {
      rule: "forbidden-file",
      file: path,
      line: 1,
      message: `不可提交 ${name}：金鑰與本機資料庫只留在本機。請從 Git 移除並確認 .gitignore 有擋；需要範本請用 .env.example（只放空值）。`,
    },
  ];
}

export function checkContent(path: string, content: string): Violation[] {
  const lines = content.split(/\r?\n/);
  const violations: Violation[] = [];

  lines.forEach((text, index) => {
    const line = index + 1;
    for (const { name, pattern } of secretPatterns) {
      if (pattern.test(text)) {
        violations.push({
          rule: "secret",
          file: path,
          line,
          message: `疑似${name}：不可把金鑰提交到 Git。請移除並改放本機環境變數，已提交過的金鑰要視為外洩並更換。`,
        });
      }
    }
    if (personalPaths.some((pattern) => pattern.test(text))) {
      violations.push({
        rule: "personal-path",
        file: path,
        line,
        message: "含個人絕對路徑：請改成相對於專案根目錄的路徑。",
      });
    }
  });

  return [...violations, ...findConflictMarkers(path, lines)];
}

// <<<<<<< 與 >>>>>>> 單獨出現就算；======= 會和 Markdown 分隔線撞，所以只有另外兩種標記也在時才算，
// 而那種情況 <<<<<<< 本身已經報了，不需要另外看 =======
function findConflictMarkers(path: string, lines: string[]): Violation[] {
  const index = lines.findIndex((text) => leadingMarker.test(text) || trailingMarker.test(text));
  if (index === -1) return [];
  return [
    {
      rule: "conflict-marker",
      file: path,
      line: index + 1,
      message: "含未解決的合併衝突標記：請解決衝突後移除標記行。",
    },
  ];
}

export function checkHygiene(path: string, content: string | null): Violation[] {
  return [...checkFileName(path), ...(content === null ? [] : checkContent(path, content))];
}
