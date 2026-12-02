import { describe, expect, it } from "vitest";
import { checkLinks, pathExistsIn } from "./links";

const exists = pathExistsIn(["README.md", "docs/api-contract.md", "docs/acceptance.md", "docs/images/logo.png"]);

describe("Markdown 相對連結", () => {
  it("指到不存在的檔案會紅，並回報行號", () => {
    const violations = checkLinks("README.md", "標題\n見 [規格](docs/missing.md)", exists);
    expect(violations.map((violation) => [violation.rule, violation.line])).toEqual([["broken-link", 2]]);
  });

  it("相對於該 Markdown 檔解析路徑", () => {
    expect(checkLinks("docs/progress.md", "[a](api-contract.md) [b](../README.md)", exists)).toEqual([]);
    expect(checkLinks("docs/progress.md", "[a](docs/api-contract.md)", exists)).toHaveLength(1);
  });

  it("存在的檔案、帶錨點的檔案與目錄不誤判", () => {
    expect(checkLinks("README.md", "[a](docs/api-contract.md#orders) [b](docs/images)", exists)).toEqual([]);
  });

  it("錨點拿掉後的檔案不存在仍會紅", () => {
    expect(checkLinks("README.md", "[a](docs/missing.md#orders)", exists)).toHaveLength(1);
  });

  it("外部網址、mailto 與純錨點不誤判", () => {
    const content = "[a](https://example.com/x) [b](http://example.com) [c](mailto:a@example.com) [d](#section)";
    expect(checkLinks("README.md", content, exists)).toEqual([]);
  });

  it("連結標題不影響路徑", () => {
    expect(checkLinks("README.md", '[a](docs/api-contract.md "規格")', exists)).toEqual([]);
  });

  it("程式碼區塊與行內程式碼裡的連結不檢查", () => {
    const content = ["```md", "[a](docs/missing.md)", "```", "`[b](docs/missing.md)`"].join("\n");
    expect(checkLinks("README.md", content, exists)).toEqual([]);
  });

  it("大小寫不同視為不存在", () => {
    expect(checkLinks("README.md", "[a](docs/API-contract.md)", exists)).toHaveLength(1);
    expect(checkLinks("README.md", "[a](Docs/images)", exists)).toHaveLength(1);
  });

  it("目錄（含結尾斜線）與專案根目錄存在", () => {
    expect(checkLinks("README.md", "[a](docs/) [b](docs/images/) [c](./)", exists)).toEqual([]);
  });

  it("跳出專案根目錄的連結視為不存在，即使檔案清單裡有同名路徑", () => {
    expect(checkLinks("README.md", "[a](../README.md)", exists)).toHaveLength(1);
    expect(checkLinks("docs/x.md", "[a](../../README.md)", exists)).toHaveLength(1);
    expect(checkLinks("README.md", "[a](docs/../../README.md)", exists)).toHaveLength(1);
  });

  it("非 Markdown 檔不檢查", () => {
    expect(checkLinks("src/a.ts", "[a](docs/missing.md)", exists)).toEqual([]);
  });
});
