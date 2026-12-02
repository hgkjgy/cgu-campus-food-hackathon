import { describe, expect, it } from "vitest";
import { checkContent, checkFileName, checkHygiene } from "./hygiene";

// 樣本用拼接組出來，原始碼本身才不會被自己的掃描抓到
const dashes = "-".repeat(5);
const pemHeader = (kind: string) => `${dashes}BEGIN ${kind}PRIVATE KEY${dashes}`;
const marker = (char: string) => char.repeat(7);
const personalPath = (...parts: string[]) => parts.join("/");

function rules(path: string, content: string): string[] {
  return checkContent(path, content).map((violation) => violation.rule);
}

describe("禁止的檔名", () => {
  it.each([".env", ".env.local", "keys/server.pem", "certs/a.key", "data/app.db", "data/app.sqlite", "data/app.sqlite3"])(
    "%s 被擋",
    (path) => {
      expect(checkFileName(path).map((violation) => violation.rule)).toEqual(["forbidden-file"]);
    },
  );

  it(".env.example 與一般檔名不誤判", () => {
    for (const path of [".env.example", "backend/.env.example", "src/environment.ts", "docs/monkey.md", "src/db.ts"]) {
      expect(checkFileName(path)).toEqual([]);
    }
  });
});

describe("金鑰樣式", () => {
  const samples: [string, string][] = [
    ["PEM 私鑰", pemHeader("")],
    ["RSA PEM 私鑰", pemHeader("RSA ")],
    ["AWS access key", "key = " + "AK" + "IA" + "ABCDEFGHIJKLMNOP"],
    ["sk- 金鑰", "token: " + "sk" + "-" + "a".repeat(20)],
    ["GitHub token", "token " + "gh" + "p_" + "a".repeat(36)],
    ["AUTH_SECRET 實際值", "AUTH_" + "SECRET=" + "supersecret1"],
    ["AIR_API_KEY 實際值", "AIR_API_" + "KEY=" + "abcdefgh1234"],
  ];

  it.each(samples)("%s 被擋", (_name, content) => {
    expect(rules("docs/x.md", content)).toEqual(["secret"]);
  });

  it("回報行號", () => {
    const [violation] = checkContent("docs/x.md", `第一行\n${pemHeader("EC ")}`);
    expect(violation?.line).toBe(2);
  });

  it(".env.example 的空值鍵不誤判", () => {
    expect(checkHygiene(".env.example", "AUTH_" + "SECRET=\n" + "AIR_API_" + "KEY=\n")).toEqual([]);
  });

  it("以 $ 或 < 開頭的值是佔位，不誤判", () => {
    expect(rules("x.md", "AUTH_" + "SECRET=" + "$" + "{AUTH_SECRET_VALUE}")).toEqual([]);
    expect(rules("x.md", "AUTH_" + "SECRET=" + "<your-secret-here>")).toEqual([]);
    expect(rules("x.md", "AIR_API_" + "KEY=" + "$" + "AIR_API_KEY_FROM_CI")).toEqual([]);
    expect(rules("x.md", "AIR_API_" + "KEY=" + "<paste-your-key>")).toEqual([]);
  });

  it("引號包住的佔位值不誤判，引號包住的實際值仍被擋", () => {
    expect(rules("x.sh", "AUTH_" + "SECRET=" + '"' + "$" + "(cat /run/secrets/auth)" + '"')).toEqual([]);
    expect(rules("x.sh", "AIR_API_" + "KEY=" + "'" + "<paste-your-key>" + "'")).toEqual([]);
    expect(rules("x.sh", "AUTH_" + "SECRET=" + '"' + "supersecret1" + '"')).toEqual(["secret"]);
  });

  it("太短的值與一般文字不誤判", () => {
    expect(rules("x.txt", "AUTH_" + "SECRET=short")).toEqual([]);
    expect(rules("x.txt", "task-management-board-with-many-parts")).toEqual([]);
    expect(rules("x.txt", "sk" + "-" + "a".repeat(19))).toEqual([]);
  });
});

describe("個人絕對路徑", () => {
  it.each([
    ["macOS", personalPath("", "Users", "alice", "project", "a.ts")],
    ["Windows", "C:" + "\\" + "Users" + "\\" + "alice" + "\\" + "project"],
    ["Windows 小寫", "c:" + "\\" + "users" + "\\" + "alice" + "\\" + "project"],
    ["Windows 雙反斜線（JSON）", "C:" + "\\\\" + "Users" + "\\\\" + "alice" + "\\\\" + "project"],
    ["Git Bash", personalPath("", "c", "Users", "alice", "project", "a.ts")],
  ])("%s 路徑被擋", (_name, path) => {
    expect(rules("docs/x.md", `開啟 ${path}`)).toEqual(["personal-path"]);
  });

  it("網址路徑、網址中的路徑與 /home/ 路由不誤判", () => {
    expect(rules("docs/x.md", "GET /api/users/123/orders")).toEqual([]);
    expect(rules("docs/x.md", "見 https://example.com/home/page/detail")).toEqual([]);
    expect(rules("src/a.ts", 'navigate("/home/orders/123")')).toEqual([]);
    expect(rules("Dockerfile", "WORKDIR " + personalPath("", "home", "app", "src"))).toEqual([]);
    expect(rules("docs/x.md", "見 https://example.com/c/Users/alice/profile")).toEqual([]);
  });
});

describe("衝突標記", () => {
  it("三種標記齊全會紅", () => {
    const content = ["a", marker("<") + " HEAD", "b", marker("="), "c", marker(">") + " main", "d"].join("\n");
    const violations = checkContent("src/a.ts", content);
    expect(violations.map((violation) => violation.rule)).toEqual(["conflict-marker"]);
    expect(violations[0]?.line).toBe(2);
  });

  it("只有 Markdown 的 ======= 分隔線不誤判", () => {
    expect(rules("docs/x.md", `標題\n${marker("=")}\n內容`)).toEqual([]);
  });

  it.each([
    ["只有 <<<<<<<", [marker("<") + " HEAD", "a"]],
    ["只有 >>>>>>>", ["a", marker(">") + " main"]],
    ["<<<<<<< 加 =======", [marker("<") + " HEAD", marker("=")]],
  ])("%s 也會紅", (_name, lines) => {
    expect(rules("src/a.ts", lines.join("\n"))).toEqual(["conflict-marker"]);
  });

  it("行首以外與不是剛好七個的符號不誤判", () => {
    expect(rules("docs/x.md", ["  " + marker("<"), "<".repeat(8), ">".repeat(6)].join("\n"))).toEqual([]);
  });
});

describe("內容為 null 的檔案", () => {
  it("不掃內容，但檔名仍檢查", () => {
    expect(checkHygiene("assets/logo.png", null)).toEqual([]);
    expect(checkHygiene("data/app.db", null).map((violation) => violation.rule)).toEqual(["forbidden-file"]);
  });
});
