import { NextRequest, NextResponse } from "next/server";

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

const headers = { "Cache-Control": "no-store" };

export function success(data: unknown, status = 200): NextResponse {
  return NextResponse.json({ data }, { status, headers });
}

export function failure(error: unknown): NextResponse {
  if (error instanceof HttpError) {
    return NextResponse.json(
      { error: { code: error.code, message: error.message } },
      { status: error.status, headers },
    );
  }
  console.error(error);
  return NextResponse.json(
    { error: { code: "INTERNAL_ERROR", message: "伺服器發生未預期錯誤。" } },
    { status: 500, headers },
  );
}

// 只檢查來源；上傳檔案等非 JSON 的寫入端點用這個。JSON 端點用 requireSameOrigin。
export function requireTrustedOrigin(request: NextRequest): void {
  const requestUrl = new URL(request.url);
  const host = request.headers.get("host");
  let expectedOrigin = requestUrl.origin;

  if (host !== null) {
    try {
      expectedOrigin = new URL(`${requestUrl.protocol}//${host}`).origin;
    } catch {
      expectedOrigin = "";
    }
  }

  const origin = request.headers.get("origin");
  if (origin !== null && origin !== expectedOrigin) {
    throw new HttpError(403, "CSRF_REJECTED", "不接受來自其他來源的請求。");
  }
}

export function requireSameOrigin(request: NextRequest): void {
  requireTrustedOrigin(request);
  const contentType = request.headers.get("content-type") ?? "";
  const mimeType = (contentType.split(";", 1)[0] ?? "").trim().toLowerCase();
  if (mimeType !== "application/json") {
    throw new HttpError(400, "INVALID_CONTENT_TYPE", "請使用 application/json。");
  }
}

export async function jsonBody(request: NextRequest): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await request.json();
    if (body === null || typeof body !== "object" || Array.isArray(body)) {
      throw new Error("not an object");
    }
    return body as Record<string, unknown>;
  } catch {
    throw new HttpError(400, "INVALID_JSON", "JSON 格式錯誤。");
  }
}
