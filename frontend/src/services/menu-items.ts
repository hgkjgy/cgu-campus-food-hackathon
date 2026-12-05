import { menuItemSchema, type MenuItem } from "../../../contract";

type MenuItemInput = Pick<MenuItem, "name" | "unit_price">;

export async function saveMenuItem(input: MenuItemInput, id: string | undefined, signal: AbortSignal) {
  const fallbackMessage = "目前無法儲存商品，請稍後再試。";
  let response: Response;
  try {
    response = await fetch(id ? `/api/menu-items/${encodeURIComponent(id)}` : "/api/menu-items", {
      method: id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal,
    });
  } catch {
    throw new Error(fallbackMessage);
  }

  const payload = await response.json().catch(() => null) as { data?: unknown; error?: { message?: unknown } } | null;
  if (!response.ok) {
    const message = payload?.error?.message;
    throw new Error(typeof message === "string" && message ? message : fallbackMessage);
  }

  const item = menuItemSchema.safeParse(payload?.data);
  if (!item.success) throw new Error(fallbackMessage);
  return item.data;
}
