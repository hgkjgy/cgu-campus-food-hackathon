import { describe, expect, it } from "vitest";
import { rankDishes } from "./student-demo";

const dish = (name: string, support_count: number) => ({ name, support_count });
const names = (dishes: { name: string }[]) => dishes.map(item => item.name);

describe("rankDishes", () => {
  it("依後端回傳的支持人數由高到低排序", () => {
    const ranked = rankDishes([dish("甲", 2), dish("乙", 4), dish("丙", 3)]);
    expect(names(ranked)).toEqual(["乙", "丙", "甲"]);
    expect(ranked.map(item => item.support_count)).toEqual([4, 3, 2]);
  });

  it("同票維持提案陣列的順序", () => {
    expect(names(rankDishes([dish("新提案", 1), dish("甲", 5), dish("乙", 1), dish("丙", 5), dish("丁", 1)])))
      .toEqual(["甲", "丙", "新提案", "乙", "丁"]);
  });

  it("不足十道時列出現有提案，且不更動原陣列", () => {
    const dishes = [dish("甲", 1), dish("乙", 2)];
    expect(names(rankDishes(dishes))).toEqual(["乙", "甲"]);
    expect(names(dishes)).toEqual(["甲", "乙"]);
    expect(rankDishes([])).toEqual([]);
  });

  it("超過十道只取前十名，支持數變動後進出榜", () => {
    const top = Array.from({ length: 10 }, (_, index) => dish("榜內" + index, 5));
    const outside = dish("榜外", 4);
    expect(names(rankDishes([outside, ...top]))).toEqual(names(top));

    // 榜外提案多兩人支持後超過同票群，擠掉陣列順序最後的那一道。
    const entered = rankDishes([{ ...outside, support_count: 6 }, ...top]);
    expect(entered).toHaveLength(10);
    expect(names(entered)).toEqual(["榜外", ...names(top).slice(0, 9)]);

    // 取消其中一人後與榜內同票；它在陣列最前面，同票時仍排第一。
    expect(names(rankDishes([{ ...outside, support_count: 5 }, ...top]))[0]).toBe("榜外");

    // 全部取消後回到榜外。
    expect(names(rankDishes([{ ...outside, support_count: 4 }, ...top]))).not.toContain("榜外");
  });
});
