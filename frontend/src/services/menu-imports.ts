import { z } from "zod";
import { draftItemSchema, menuItemSchema, type MenuItem } from "../../../contract";

const importSchema = z.object({ id: z.string().min(1), draft_items: z.array(draftItemSchema) });
export type MenuImportDraft = z.infer<typeof importSchema>;

async function send(url: string, init: RequestInit, fallback: string) {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new Error(fallback);
  }
  const payload = await response.json().catch(() => null) as { data?: unknown; error?: { message?: unknown } } | null;
  if (!response.ok) {
    const message = payload?.error?.message;
    throw new Error(typeof message === "string" && message ? message : fallback);
  }
  return payload?.data;
}

export async function recognizeMenu(image: File, signal: AbortSignal): Promise<MenuImportDraft> {
  const fallback = "菜單辨識失敗，請重試或改用手動新增。";
  const body = new FormData();
  body.append("image", image);
  const draft = importSchema.safeParse(await send("/api/menu-imports", { method: "POST", body, signal }, fallback));
  if (!draft.success) throw new Error(fallback);
  return draft.data;
}

export async function publishMenuImport(id: string, items: Pick<MenuItem, "name" | "unit_price">[], signal: AbortSignal) {
  await send(`/api/menu-imports/${encodeURIComponent(id)}/publish`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items }),
    signal,
  }, "目前無法上架，請稍後再試。");
}

export async function fetchOwnMenuItems(signal: AbortSignal) {
  const items = z.array(menuItemSchema).safeParse(await send("/api/menu-items", { signal }, "商品已上架，但清單更新失敗，請重新整理。"));
  if (!items.success) throw new Error("商品已上架，但清單更新失敗，請重新整理。");
  return items.data;
}
