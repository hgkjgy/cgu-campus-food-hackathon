import { describe, expect, it } from "vitest";
import { checkDesignTokens, legacyStyleFiles, tokensFile } from "./design-tokens";

const newFile = "frontend/src/features/vendor/a.css";
const legacyFile = "app/globals.css";

function summary(path: string, css: string): Array<[string, number]> {
  return checkDesignTokens(path, css).map((violation) => [violation.rule, violation.line]);
}

describe("舊檔清單", () => {
  it("正好是四個既有 CSS 檔", () => {
    expect([...legacyStyleFiles].sort()).toEqual([
      "app/globals.css",
      "app/student/trucks/[slug]/profile.css",
      "frontend/src/features/student/student-orders.css",
      "frontend/src/features/student/student-preview.css",
    ]);
  });
});

describe("範圍", () => {
  it("token 檔本身與非 CSS 檔不檢查", () => {
    expect(checkDesignTokens(tokensFile, ":root { --brand: #fff; font-family: serif; }")).toEqual([]);
    expect(checkDesignTokens("frontend/src/a.ts", "const x = '--brand: #fff';")).toEqual([]);
  });
});

describe("token-definition：自訂屬性只能定義在 token 檔", () => {
  it("在其他 CSS 檔定義變數會紅，並回報行號", () => {
    expect(summary(newFile, ".a {\n  color: red;\n  --brand: blue;\n}")).toEqual([["token-definition", 3]]);
  });

  it("舊檔裡定義變數也會紅", () => {
    expect(summary(legacyFile, ":root { --ink: 1; }")).toEqual([["token-definition", 1]]);
  });

  it("使用變數與註解裡的 --x: 1 不誤判", () => {
    expect(summary(newFile, ".a { color: var(--ink); }\n/* --x: 1; */")).toEqual([]);
    expect(summary(newFile, ".a { background: var(--a, var(--b)); }")).toEqual([]);
  });
});

describe("raw-color：不可寫死色碼", () => {
  it.each([
    ["#fff", ".a { color: #fff; }"],
    ["#1d3155", ".a { color: #1d3155; }"],
    ["大寫 #FFAA00", ".a { color: #FFAA00; }"],
    ["#ffffff40", ".a { color: #ffffff40; }"],
    ["#fff8（4 位）", ".a { color: #fff8; }"],
    ["rgb(", ".a { color: rgb(0 0 0 / 10%); }"],
    ["rgba(", ".a { color: rgba(0, 0, 0, .1); }"],
    ["hsl(", ".a { color: hsl(10 20% 30%); }"],
    ["hsla(", ".a { color: HSLA(10, 20%, 30%, .5); }"],
    ["oklch(", ".a { color: oklch(60% 0.1 200); }"],
    ["oklab(", ".a { color: oklab(60% 0.1 0.1); }"],
    ["lab(", ".a { color: lab(50% 40 59); }"],
    ["lch(", ".a { color: lch(50% 40 59); }"],
    ["hwb(", ".a { color: hwb(194 0% 0%); }"],
    ["color(", ".a { color: color(display-p3 1 0 0); }"],
    ["color-mix 裡的 #fff", ".a { color: color-mix(in srgb, #fff 50%, var(--ink)); }"],
  ])("%s 會被抓到", (_name, css) => {
    expect(summary(newFile, css)).toEqual([["raw-color", 1]]);
  });

  it("color-mix 只用變數、my-rgb( 與七個字元的 #abcdefg 不誤判", () => {
    expect(summary(newFile, ".a { color: color-mix(in srgb, var(--a), var(--b)); }")).toEqual([]);
    expect(summary(newFile, ".a { width: my-rgb(1); }")).toEqual([]);
    expect(summary(newFile, ".a { width: my-lab(1); }")).toEqual([]);
    expect(summary(newFile, ".a { color: #abcdefg; }")).toEqual([]);
  });

  it("字串裡的跳脫引號不會讓字串提早結束", () => {
    expect(summary(newFile, '.a::after { content: "\\"#fff"; } .b { color: var(--ink); }')).toEqual([]);
  });

  it("一個宣告多個色碼回報多筆；同一行多個宣告各自回報", () => {
    expect(summary(newFile, ".a { background: linear-gradient(#fff, #000); }")).toEqual([
      ["raw-color", 1],
      ["raw-color", 1],
    ]);
    expect(summary(newFile, ".a { color: #fff; background: #000; }")).toEqual([
      ["raw-color", 1],
      ["raw-color", 1],
    ]);
  });

  it("一行多條規則、巢狀 @media 與 CRLF 的行號正確", () => {
    const css = ".a { color: var(--ink); } .b { color: #fff; }\r\n@media (min-width: 1px) {\r\n  .c {\r\n    color: #000;\r\n  }\r\n}\r\n";
    expect(summary(newFile, css)).toEqual([
      ["raw-color", 1],
      ["raw-color", 4],
    ]);
    const container = "@container card (min-width: 1px) {\n  @media print {\n    .c { color: rgb(0 0 0); }\n  }\n}";
    expect(summary(newFile, container)).toEqual([["raw-color", 3]]);
  });

  it("跨行的值回報色碼所在行", () => {
    expect(summary(newFile, ".a {\n  background:\n    linear-gradient(\n      #fff,\n      var(--x));\n}")).toEqual([["raw-color", 4]]);
  });

  it("ID 選擇器不誤判", () => {
    expect(summary(newFile, "#add { color: var(--ink); }\n#fade a { margin: 0; }\n.a #bee, #abc.d { padding: 0; }")).toEqual([]);
  });

  it("註解、url(...) 裡的 #、引號字串、var(--white) 不誤判", () => {
    const css = [
      "/* color: #fff; rgb(0 0 0) */",
      ".a { background: url(icons.svg#abc); }",
      ".b { background: url( icons.svg#fff ); }",
      '.c { background: url("icons.svg#fff"); }',
      '.d::after { content: "#fff rgb(1)"; }',
      ".e::after { content: '#000'; }",
      ".f { color: var(--white); /* #fff */ }",
    ].join("\n");
    expect(summary(newFile, css)).toEqual([]);
  });

  it("註解與字串之後的色碼仍會抓到，行號不跑掉", () => {
    expect(summary(newFile, '/* a\nb */\n.a::after { content: "x"; }\n.b { color: #fff; }')).toEqual([["raw-color", 4]]);
  });

  it("不是色碼的 # 片段不誤判", () => {
    expect(summary(newFile, ".a { background: url(x.svg#ab); color: var(--c); }")).toEqual([]);
  });

  it("舊檔與 token 檔裡的色碼不檢查", () => {
    for (const path of legacyStyleFiles) expect(summary(path, ".a { color: #fff; background: rgb(0 0 0); }")).toEqual([]);
    expect(summary(tokensFile, ":root { --a: #fff; }")).toEqual([]);
  });
});

describe("raw-font：font-family 要用變數", () => {
  it("寫死字型會紅", () => {
    expect(summary(newFile, '.a { font-family: "Noto Serif TC", serif; }')).toEqual([["raw-font", 1]]);
    expect(summary(newFile, ".a {\n  font-family:serif\n}")).toEqual([["raw-font", 2]]);
  });

  it("使用變數與 inherit、initial、unset、revert 不誤判", () => {
    const css = [
      ".a { font-family: var(--font-sans); }",
      ".b { font-family: inherit; }",
      ".c { font-family: initial; }",
      ".d { font-family: unset; }",
      ".e { font-family: revert; }",
      ".f { font-family: var(--font-sans), serif; }",
      ".g { font-family: revert-layer; }",
      ".h { font-family: inherit !important; }",
    ].join("\n");
    expect(summary(newFile, css)).toEqual([]);
  });

  it("@font-face 區塊裡的 font-family 是在命名字型，不回報", () => {
    expect(summary(newFile, '@font-face { font-family: "Brand"; src: url(brand.woff2); }')).toEqual([]);
  });

  it("@font-face 區塊結束後的規則照常檢查，行號正確", () => {
    const css = '@font-face {\n  font-family: "Brand";\n  src: url(brand.woff2);\n}\n.a { font-family: serif; }';
    expect(summary(newFile, css)).toEqual([["raw-font", 5]]);
  });

  it("font 縮寫不檢查", () => {
    expect(summary(newFile, ".a { font: 700 1rem/1.4 serif; }")).toEqual([]);
  });

  it("註解與字串裡的 font-family 不誤判", () => {
    expect(summary(newFile, '/* font-family: serif; */\n.a::after { content: "font-family: serif;"; }')).toEqual([]);
  });

  it("舊檔不檢查", () => {
    expect(summary(legacyFile, ".a { font-family: serif; }")).toEqual([]);
  });
});

describe("訊息", () => {
  it("用繁體中文指到 token 檔", () => {
    const violations = checkDesignTokens(newFile, ".a { --x: 1; color: #fff; font-family: serif; }");
    expect(violations.length).toBeGreaterThan(0);
    for (const violation of violations) {
      expect(violation.message).toContain("frontend/src/shared/tokens.css");
      expect(violation.file).toBe(newFile);
    }
  });
});
