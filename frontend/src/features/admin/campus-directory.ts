import { campusDirectorySchema, type CampusDirectory } from "../../../../contract/campus-directory";

export type { CampusDirectory };

export async function loadCampusDirectory(signal?: AbortSignal): Promise<CampusDirectory> {
  const response = await fetch("/api/campus-directory", { credentials: "same-origin", cache: "no-store", signal });
  if (!response.ok) {
    if (response.status === 401) throw new Error("請先登入校方帳號。");
    if (response.status === 403) throw new Error("此帳號無法讀取校方名稱對照。");
    throw new Error(`無法載入餐車與場地名稱（HTTP ${response.status}）。`);
  }
  const result = campusDirectorySchema.safeParse((await response.json())?.data);
  if (!result.success) throw new Error("餐車與場地名稱資料格式不符。");
  return result.data;
}

type VendorRef = { vendor_id: string; vendor_name?: string | null };
type LocationRef = { location_id: string; location_name?: string | null };
const venueTones = ["apricot", "jade", "indigo", "plum"] as const;

export function resolveVendorName(directory: CampusDirectory, item: VendorRef): string {
  return directory.vendors.find(vendor => vendor.id === item.vendor_id)?.name || item.vendor_name?.trim() || item.vendor_id;
}

export function resolveLocationName(directory: CampusDirectory, item: LocationRef): string {
  return directory.locations.find(location => location.id === item.location_id)?.name || item.location_name?.trim() || item.location_id;
}

export function resolveVenueTone(directory: CampusDirectory, item: LocationRef) {
  switch (resolveLocationName(directory, item)) {
    case "明德樓": return "apricot";
    case "工院": return "jade";
    case "管院": return "indigo";
    case "蘊德樓":
    case "韻德樓": return "plum";
  }
  if (!directory.locations.some(location => location.id === item.location_id)) return "neutral";
  // 新增場地依固定識別碼配色，目錄排序與場地改名不影響配色。
  let index = 0;
  for (const character of item.location_id) index = (index + character.charCodeAt(0)) % venueTones.length;
  return venueTones[index]!;
}
