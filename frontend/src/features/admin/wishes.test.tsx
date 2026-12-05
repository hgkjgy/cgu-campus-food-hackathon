import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import Wishes from "./Wishes";
import { currentRound, wishCategories } from "../student/student-demo";

test("具名提名只在展示模式列出，種類排行獨立載入", () => {
  const live = renderToStaticMarkup(<Wishes demo={false} />);
  const demo = renderToStaticMarkup(<Wishes demo />);
  expect(live).toContain("具名餐車提名票數待串接");
  expect(live).toContain("正在讀取種類票數");
  for (const candidate of currentRound.candidates) {
    expect(demo).toContain(candidate.name);
    expect(live).not.toContain(candidate.name);
  }
  for (const category of wishCategories) expect(demo).toContain(category.name);
});
