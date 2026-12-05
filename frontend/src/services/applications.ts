import { z } from "zod";
import { applicationSchema, eventSchema, type Application } from "../../../contract";

const scheduledEventSchema = eventSchema.extend({ vendor_name: z.string() });
export type ScheduledEvent = z.infer<typeof scheduledEventSchema>;
export type ApplicationInput = Pick<Application, "location_id" | "service_date" | "slot">;

async function request<T>(schema: z.ZodType<T>, fallbackMessage: string, url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { cache: "no-store", ...init });
  } catch {
    throw new Error(fallbackMessage);
  }
  const payload = await response.json().catch(() => null) as { data?: unknown; error?: { message?: unknown } } | null;
  if (!response.ok) {
    const message = payload?.error?.message;
    throw new Error(typeof message === "string" && message ? message : fallbackMessage);
  }
  const parsed = schema.safeParse(payload?.data);
  if (!parsed.success) throw new Error(fallbackMessage);
  return parsed.data;
}

export function listMyApplications(signal?: AbortSignal) {
  return request(applicationSchema.array(), "目前無法取得進駐申請，請稍後再試。", "/api/applications", { signal });
}

export function listScheduledEvents(serviceDate: string, signal?: AbortSignal) {
  return request(scheduledEventSchema.array(), "目前無法取得當日排程。",
    `/api/events?service_date=${encodeURIComponent(serviceDate)}`, { signal });
}

export function submitApplication(input: ApplicationInput) {
  return request(applicationSchema, "目前無法送出申請，請稍後再試。", "/api/applications", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}
