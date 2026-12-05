import { describe, expect, it } from "vitest";
import { checkTestSlots, checkTypescriptOnly } from "./test-slot";

describe("後端功能的測試槽", () => {
  it("有程式沒測試會紅", () => {
    const violations = checkTestSlots(["backend/features/orders/service.ts"]);
    expect(violations.map((violation) => [violation.rule, violation.file])).toEqual([
      ["missing-test", "backend/features/orders/service.ts"],
    ]);
    expect(violations[0]?.message).toContain("orders");
  });

  it("同目錄加上 service.test.ts 就綠", () => {
    expect(checkTestSlots(["backend/features/orders/service.ts", "backend/features/orders/service.test.ts"])).toEqual([]);
  });

  it("backend/tests/ 底下檔名含功能名稱的測試也算", () => {
    expect(checkTestSlots(["backend/features/orders/service.ts", "backend/tests/orders.test.ts"])).toEqual([]);
  });

  it("backend/tests/ 底下以功能名稱加 - 開頭的測試也算", () => {
    expect(checkTestSlots(["backend/features/orders/service.ts", "backend/tests/orders-flow.test.ts"])).toEqual([]);
  });

  it("功能名稱要完整比對：preview.test.ts 不滿足 review", () => {
    expect(checkTestSlots(["backend/features/review/service.ts", "backend/tests/preview.test.ts"])).toHaveLength(1);
    expect(checkTestSlots(["backend/features/review/service.ts", "backend/tests/reviews.test.ts"])).toHaveLength(1);
    expect(checkTestSlots(["backend/features/review/service.ts", "backend/features/preview/a.test.ts"])).toHaveLength(1);
  });

  it(".d.ts 不算需要測試的原始碼", () => {
    expect(checkTestSlots(["backend/features/orders/types.d.ts"])).toEqual([]);
  });

  it("別的功能的測試不算", () => {
    const paths = ["backend/features/orders/service.ts", "backend/tests/reviews.test.ts", "backend/features/reviews/a.test.ts"];
    expect(checkTestSlots(paths)).toHaveLength(1);
  });

  it("只有 .gitkeep 或只有測試檔不要求測試", () => {
    expect(checkTestSlots(["backend/features/orders/.gitkeep", "backend/features/reviews/a.test.ts"])).toEqual([]);
  });

  it("每個沒測試的功能各報一次", () => {
    const paths = ["backend/features/orders/a.ts", "backend/features/orders/b.ts", "backend/features/menu/a.ts"];
    expect(checkTestSlots(paths)).toHaveLength(2);
  });
});

describe("原始碼只能是 TypeScript", () => {
  it("獨立的校方 HTML 頁面不能繞過前端 TypeScript 規則", () => {
    const path = "public/school-admin.html";
    expect(checkTypescriptOnly([path, "public/images/student/truck.webp", "docs/example.html"]))
      .toMatchObject([{ rule: "typescript-only", file: path }]);
  });

  it.each([
    "backend/features/orders/service.js",
    "backend/shared/util.mjs",
    "frontend/src/app.jsx",
    "frontend/src/features/student/page.cjs",
    "app/page.js",
    "app/a/b.mjs",
    "app/admin/index.html",
  ])("%s 被擋", (path) => {
    expect(checkTypescriptOnly([path]).map((violation) => violation.rule)).toEqual(["typescript-only"]);
  });

  it("app/ 底下的 TypeScript 不誤判", () => {
    expect(checkTypescriptOnly(["app/page.tsx", "app/layout.tsx"])).toEqual([]);
  });

  it("TypeScript、設定檔與其他目錄的 .js 不誤判", () => {
    const paths = ["backend/features/orders/service.ts", "frontend/src/app.tsx", "eslint.config.js", "frontend/vite.config.js"];
    expect(checkTypescriptOnly(paths)).toEqual([]);
  });
});
