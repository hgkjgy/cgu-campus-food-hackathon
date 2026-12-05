import { z } from "zod";
import { applicationSchema, eventSchema, type ApplicationStatus, type Slot } from "../../../../contract";
import { loadCampusDirectory, type CampusDirectory } from "./campus-directory";

type PreviewSlot = Slot | "breakfast";
export type ScheduleItem = {
  id: string; vendor_id: string; vendor_name?: string; location_id: string; location_name?: string;
  service_date: string; slot: PreviewSlot;
};
export type ReviewItem = ScheduleItem & { status: ApplicationStatus; reject_reason: string | null };
export type ReviewPayload = { status: Extract<ApplicationStatus, "approved"> }
  | { status: Extract<ApplicationStatus, "rejected">; reject_reason: string };

const periods = {
  breakfast: { label: "早餐", start: "07:00", end: "12:00" },
  lunch: { label: "午餐", start: "11:00", end: "13:00" },
  dinner: { label: "晚間", start: "19:00", end: "23:00" },
};
const livePeriods = {
  lunch: { label: "午餐", start: "11:00", end: "14:00" },
  dinner: { label: "晚餐", start: "17:00", end: "20:00" },
};
function period(slot: PreviewSlot, demo: boolean) {
  return demo || slot === "breakfast" ? periods[slot] : livePeriods[slot];
}
export function periodLabel(slot: PreviewSlot, demo: boolean) {
  const p = period(slot, demo);
  return p.label + " " + p.start + "–" + p.end;
}
export function overlapWindow(a: ScheduleItem, b: ScheduleItem, demo: boolean): string | null {
  if (a.location_id !== b.location_id || a.service_date !== b.service_date) return null;
  const first = period(a.slot, demo), second = period(b.slot, demo);
  const start = first.start > second.start ? first.start : second.start;
  const end = first.end < second.end ? first.end : second.end;
  return start < end ? start + "–" + end : null;
}
export const demoVenues: { id: string; name: string; tone: string; slots: PreviewSlot[] }[] = [
  { id: "preview_mingde", name: "明德樓", tone: "apricot", slots: ["dinner"] },
  { id: "preview_engineering", name: "工院", tone: "jade", slots: ["lunch"] },
  { id: "preview_management", name: "管院", tone: "indigo", slots: ["breakfast", "lunch"] },
  { id: "preview_yunde", name: "韻德樓", tone: "plum", slots: ["dinner"] },
];
const trucks = { tea: "青柚茶車", pasta: "羅勒義麵號", cake: "小島甜點", bento: "日光餐盒", bites: "山邊小食", veg: "田野蔬食" };
const demoDirectory: CampusDirectory = {
  vendors: Object.entries(trucks).map(([id, name]) => ({ id: "vendor_" + id, name })),
  locations: demoVenues.map(({ id, name }) => ({ id, name })),
};
function sample(id: string, truck: keyof typeof trucks, location: string, day: string, slot: PreviewSlot, status: ApplicationStatus = "approved", reason: string | null = null): ReviewItem {
  return { id: "application_" + id, vendor_id: "vendor_" + truck, location_id: "preview_" + location,
    service_date: "2026-12-" + day, slot, status, reject_reason: reason };
}
let demoApplications = [
  sample("006", "tea", "mingde", "06", "dinner", "pending"),
  sample("005", "pasta", "management", "05", "lunch", "pending"),
  sample("004", "cake", "yunde", "08", "dinner", "pending"),
  sample("003", "bento", "management", "05", "breakfast"),
  sample("002", "pasta", "engineering", "05", "lunch"),
  sample("007", "bites", "mingde", "05", "dinner"),
  sample("008", "tea", "yunde", "05", "dinner"),
  sample("001", "veg", "engineering", "04", "lunch", "rejected", "場地當日維護。"),
  sample("009", "cake", "yunde", "02", "dinner"), sample("010", "veg", "management", "04", "lunch"),
  sample("011", "bento", "engineering", "08", "lunch"), sample("012", "tea", "yunde", "11", "dinner"),
  sample("013", "bites", "mingde", "14", "dinner"), sample("014", "pasta", "engineering", "16", "lunch"),
  sample("015", "bento", "management", "18", "breakfast"), sample("016", "cake", "yunde", "22", "dinner"),
  sample("017", "veg", "engineering", "24", "lunch"), sample("018", "tea", "mingde", "28", "dinner"),
  sample("019", "pasta", "management", "30", "lunch"),
];
export function scheduleToday(demo: boolean) {
  return demo ? "2026-12-05" : new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Taipei" }).format(new Date());
}
export async function readDirectory(demo: boolean, signal?: AbortSignal) {
  return demo ? demoDirectory : loadCampusDirectory(signal);
}

const names = { vendor_name: z.string().optional(), location_name: z.string().optional() };
const application = z.object({ ...applicationSchema.shape, ...names });
const event = z.object({ ...eventSchema.shape, ...names });
export class ApplicationAlreadyReviewedError extends Error {
  constructor() { super("這筆申請已審核過。"); }
}

async function request<T>(url: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  const response = await fetch("/api/" + url, { credentials: "same-origin", cache: "no-store", ...init });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401) throw new Error("請先登入校方帳號，再重新讀取。");
    if (response.status === 403) throw new Error("目前帳號沒有校方操作權限。");
    if (response.status === 409 && body?.error?.code === "INVALID_STATUS") throw new ApplicationAlreadyReviewedError();
    throw new Error(typeof body?.error?.message === "string" ? body.error.message : "校方服務目前無法取得資料。");
  }
  const parsed = z.object({ data: schema }).safeParse(body);
  if (!parsed.success) throw new Error("校方服務回傳的資料格式有誤。");
  return parsed.data.data;
}
export async function readApplications(demo: boolean, signal?: AbortSignal): Promise<ReviewItem[]> {
  return demo ? demoApplications : request("applications", z.array(application), { signal });
}
export async function readEvents(date: string, demo: boolean, signal?: AbortSignal): Promise<ScheduleItem[]> {
  if (!demo) return request("events?" + new URLSearchParams({ service_date: date }), z.array(event), { signal });
  return demoApplications.filter(item => item.status === "approved" && item.service_date === date)
    .map(item => ({ ...item, id: item.id.replace("application_", "event_") }));
}
export async function readMonthEvents(month: string, demo: boolean, signal?: AbortSignal): Promise<ScheduleItem[]> {
  const approved = demo ? demoApplications : await request("applications?status=approved", z.array(application), { signal });
  const days = [...new Set(approved.filter(item => item.status === "approved" && item.service_date.startsWith(month + "-")).map(item => item.service_date))];
  const results: ScheduleItem[] = [];
  for (let offset = 0; offset < days.length; offset += 4) {
    const batch = await Promise.all(days.slice(offset, offset + 4).map(day => readEvents(day, demo, signal)));
    results.push(...batch.flat());
  }
  return results;
}
export async function reviewApplication(item: ReviewItem, payload: ReviewPayload, demo: boolean) {
  const reason = payload.status === "rejected" ? payload.reject_reason.trim() : null;
  if (reason === "") throw new Error("請填寫退回理由。");
  if (!demo) {
    const result = await request("applications/" + encodeURIComponent(item.id), z.object({ application, event: event.nullable() }), {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
    });
    if (result.application.id !== item.id || result.application.status !== payload.status ||
      (payload.status === "approved" && result.event?.application_id !== item.id)) throw new Error("未取得完整審核結果，請重新讀取申請狀態。");
    return;
  }
  const current = demoApplications.find(row => row.id === item.id);
  if (current?.status !== "pending") throw new ApplicationAlreadyReviewedError();
  if (payload.status === "approved" && demoApplications.some(row => row.status === "approved" && overlapWindow(row, current, true))) {
    throw new Error("排程衝突，此場地在這段時間已有餐車。");
  }
  demoApplications = demoApplications.map(row => row.id !== item.id ? row : { ...row, status: payload.status, reject_reason: reason });
}
