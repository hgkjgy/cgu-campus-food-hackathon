import type { Order, PickupStage, Slot } from "../../../contract";

const preparingLeadMs = 30 * 60 * 1000;
const slotLetters: Record<Slot, string> = { lunch: "A", dinner: "B" };

/**
 * 畫面上的取餐進度。契約的訂單狀態只有 reserved／collected，這裡只是依場次開始時間推導：
 * 開始前 30 分鐘以前是已接單，開始前 30 分鐘內是準備中，場次開始後（含已結束）是可取餐。
 */
export function pickupStage(status: Order["status"], startsAt: Date, now: Date): PickupStage {
  if (status === "collected") return "collected";
  const untilStart = startsAt.getTime() - now.getTime();
  if (untilStart <= 0) return "ready";
  return untilStart <= preparingLeadMs ? "preparing" : "accepted";
}

/** 取餐號碼：時段字母加上訂單在該場次內的序號，例如 A027。 */
export function pickupNumber(slot: Slot, sequence: number): string {
  return `${slotLetters[slot]}${String(sequence).padStart(3, "0")}`;
}
