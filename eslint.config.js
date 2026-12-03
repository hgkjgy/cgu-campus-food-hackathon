import js from "@eslint/js";
import nextPlugin from "@next/eslint-plugin-next";
import tseslint from "typescript-eslint";

const enumValues = ["pending", "approved", "rejected", "reserved", "collected", "draft", "published", "lunch", "dinner"]
  .map((value) => `Literal[value="${value}"]`)
  .join(", ");
const enumMessage = "狀態值與時段只能在 contract/enums.ts 定義：請從 contract 匯入，不要在這裡重新列一份。";
const backendMessage = "前端不可匯入後端模組：共用的資料形狀請放在 contract/。";
const frontendMessage = "後端不可匯入前端模組：共用的資料形狀請放在 contract/。";
const demoDataMessage = "正式前端程式不可匯入示範資料：請串接真實 API（測試檔不受限）。";

const backendImports = { group: ["**/backend", "**/backend/**"], message: backendMessage };
const frontendImports = { group: ["**/frontend", "**/frontend/**"], message: frontendMessage };
const demoDataImports = { group: ["**/demo-data.json"], message: demoDataMessage };

// 靜態 import 用 no-restricted-imports；import() 用 no-restricted-syntax 補上同樣的限制
const dynamicImport = (pattern, message) => ({ selector: `ImportExpression[source.value=${pattern}]`, message });
const dynamicBackend = dynamicImport("/(?:^|\\/)backend(?:\\/|$)/", backendMessage);
const dynamicFrontend = dynamicImport("/(?:^|\\/)frontend(?:\\/|$)/", frontendMessage);
const dynamicDemoData = dynamicImport("/demo-data\\.json$/", demoDataMessage);

const enumSyntax = [
  {
    // 只看聯集的直接成員；Extract<...>、Exclude<...> 是從 contract 的型別裡挑，不是重新定義
    selector: `TSUnionType:not(TSTypeReference[typeName.name=/^(?:Extract|Exclude)$/] > TSTypeParameterInstantiation > TSUnionType):has(> TSLiteralType:has(:matches(${enumValues})))`,
    message: enumMessage,
  },
  {
    selector: `CallExpression[callee.object.name="z"][callee.property.name="enum"]:has(ArrayExpression >:matches(${enumValues}))`,
    message: enumMessage,
  },
];

// 同一批檔案上，同名規則後面的設定會整個蓋掉前面的，所以每個範圍的規則都要完整列出
export default tseslint.config(
  {
    ignores: ["**/node_modules/", "**/dist/", "**/build/", "**/coverage/", ".*/", "next-env.d.ts"],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    ...nextPlugin.configs["core-web-vitals"],
    files: ["app/**", "frontend/**"],
  },
  {
    // app/ 是把前後端接起來的路由層，所以可以匯入 backend 與 frontend
    files: ["app/**"],
    rules: {
      "no-restricted-syntax": ["error", ...enumSyntax],
    },
  },
  {
    files: ["app/**"],
    ignores: ["**/*.test.ts", "**/*.test.tsx"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [demoDataImports] }],
      "no-restricted-syntax": ["error", ...enumSyntax, dynamicDemoData],
    },
  },
  {
    files: ["frontend/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [backendImports] }],
      "no-restricted-syntax": ["error", ...enumSyntax, dynamicBackend],
    },
  },
  {
    files: ["frontend/src/**"],
    ignores: ["**/*.test.ts", "**/*.test.tsx"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [backendImports, demoDataImports] }],
      "no-restricted-syntax": ["error", ...enumSyntax, dynamicBackend, dynamicDemoData],
    },
  },
  {
    files: ["backend/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [frontendImports] }],
      "no-restricted-syntax": ["error", ...enumSyntax, dynamicFrontend],
    },
  },
);
