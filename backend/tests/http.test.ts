import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { HttpError, jsonBody, requireSameOrigin } from "../shared/http";

function makeRequest(
  url: string,
  headers: Record<string, string> = {},
  body = "{}",
): NextRequest {
  return new NextRequest(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...headers,
    },
    body,
  });
}

function expectHttpError(action: () => void, status: number, code: string): void {
  try {
    action();
    throw new Error("expected HttpError");
  } catch (error) {
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status, code });
  }
}

describe("HTTP shared helpers", () => {
  it("使用原始 Host 判斷被 NextRequest 正規化的 127.0.0.1 同源請求", () => {
    const request = makeRequest("http://127.0.0.1:3000/test", {
      host: "127.0.0.1:3000",
      origin: "http://127.0.0.1:3000",
    });

    expect(request.url).toBe("http://localhost:3000/test");
    expect(() => requireSameOrigin(request)).not.toThrow();
  });

  it("允許 localhost 同源，拒絕不同 host、port 或 scheme 的 Origin", () => {
    expect(() =>
      requireSameOrigin(
        makeRequest("http://localhost:3000/test", {
          host: "localhost:3000",
          origin: "http://localhost:3000",
        }),
      ),
    ).not.toThrow();

    for (const origin of [
      "http://127.0.0.1:3000",
      "http://localhost:3001",
      "https://localhost:3000",
    ]) {
      expectHttpError(
        () =>
          requireSameOrigin(
            makeRequest("http://localhost:3000/test", {
              host: "localhost:3000",
              origin,
            }),
          ),
        403,
        "CSRF_REJECTED",
      );
    }
  });

  it.each(["null", "", "not-an-origin"])('拒絕無效 Origin %j', (origin) => {
    expectHttpError(
      () =>
        requireSameOrigin(
          makeRequest("http://localhost:3000/test", {
            host: "localhost:3000",
            origin,
          }),
        ),
      403,
      "CSRF_REJECTED",
    );
  });

  it("Origin 未提供時允許 HTTP 工具呼叫", () => {
    expect(() =>
      requireSameOrigin(
        makeRequest("http://localhost:3000/test", {
          host: "localhost:3000",
        }),
      ),
    ).not.toThrow();
  });

  it("接受大小寫不同且帶 charset 的 application/json", () => {
    expect(() =>
      requireSameOrigin(
        makeRequest("http://localhost:3000/test", {
          host: "localhost:3000",
          origin: "http://localhost:3000",
          "content-type": " Application/JSON ; charset=utf-8 ",
        }),
      ),
    ).not.toThrow();
  });

  it.each(["text/plain", "application/jsonp", "application/json-patch+json"])(
    "拒絕 MIME 主類型不是 application/json 的 Content-Type %s",
    (contentType) => {
      expectHttpError(
        () =>
          requireSameOrigin(
            makeRequest("http://localhost:3000/test", {
              host: "localhost:3000",
              origin: "http://localhost:3000",
              "content-type": contentType,
            }),
          ),
        400,
        "INVALID_CONTENT_TYPE",
      );
    },
  );

  it.each(["not-json", '"a string"', "[]", "null"])(
    "jsonBody 拒絕非法 JSON 或非 object body %j",
    async (body) => {
      await expect(
        jsonBody(
          makeRequest(
            "http://localhost:3000/test",
            { host: "localhost:3000" },
            body,
          ),
        ),
      ).rejects.toMatchObject({ status: 400, code: "INVALID_JSON" });
    },
  );
});
