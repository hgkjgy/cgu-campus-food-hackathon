import { z } from "zod";
import { eventSchema, wishCategorySchema, wishSchema } from "../../../../contract";

const eventList = z.array(z.object({
  ...eventSchema.shape,
  vendor_name: z.string().min(1).optional(),
}));

const wishVoteFields = {
  vote_count: z.int().nonnegative(),
  has_wished: z.boolean(),
};
const wishCategoryList = z.array(z.object({ ...wishCategorySchema.shape, ...wishVoteFields }));
const wishVote = z.object({ category_id: wishSchema.shape.category_id, ...wishVoteFields });
const errorEnvelope = z.object({ error: z.object({ code: z.string(), message: z.string() }) });

export type StudentServiceEvent = z.infer<typeof eventList>[number];
export type StudentWishCategory = z.infer<typeof wishCategoryList>[number];

export class StudentCampusApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
    this.name = "StudentCampusApiError";
  }
}

async function request<T>(path: string, schema: z.ZodType<T>, operation: string, options: RequestInit) {
  let response: Response;
  try {
    response = await fetch(path, {
      credentials: "same-origin",
      cache: "no-store",
      ...options,
      headers: { Accept: "application/json", ...options.headers },
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new StudentCampusApiError(`${operation}失敗，目前無法連線。`, 0);
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const parsed = errorEnvelope.safeParse(payload);
    const error = parsed.success ? parsed.data.error : undefined;
    const message = response.status === 401 ? "請先登入共用帳號，再重新載入。"
      : response.status === 403 ? "目前的帳號沒有操作權限。"
      : error?.message || `${operation}失敗，請重試。`;
    throw new StudentCampusApiError(message, response.status, error?.code);
  }

  const parsed = z.object({ data: schema }).safeParse(payload);
  if (!parsed.success) throw new StudentCampusApiError(`${operation}收到的資料格式不符合約定。`, response.status);
  return parsed.data.data;
}

export async function fetchStudentEvents(date: string, signal: AbortSignal) {
  const query = new URLSearchParams({ service_date: date });
  const events = await request(`/api/events?${query}`, eventList, "載入場次", { signal });
  return events.filter(event => event.service_date === date);
}

export function fetchStudentWishCategories(signal: AbortSignal) {
  return request("/api/wish-categories", wishCategoryList, "載入許願類別", { signal });
}

export function updateStudentWish(categoryId: string, cancel: boolean, signal: AbortSignal) {
  const result = wishVote.refine(vote => vote.category_id === categoryId && vote.has_wished === !cancel);
  if (cancel) {
    return request(`/api/wishes/${encodeURIComponent(categoryId)}`, result, "取消許願", { method: "DELETE", signal });
  }
  return request("/api/wishes", result, "送出許願", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ category_id: categoryId }),
    signal,
  });
}
