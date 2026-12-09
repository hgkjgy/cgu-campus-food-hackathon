export const pickupStages = {
  accepted: { label: "已接單", message: "你的預訂已成立" },
  preparing: { label: "準備中", message: "距離預定取餐時段不到 30 分鐘" },
  ready: { label: "可取餐", message: "已到預定取餐時段" },
  collected: { label: "已取餐", message: "餐點已領取" },
} as const;

const shortDate = new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", month: "numeric", day: "numeric" });
const shortTime = new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function orderDate(value: string) {
  return shortDate.format(new Date(value));
}

export function orderTime(value: string) {
  return `${orderDate(value)} ${shortTime.format(new Date(value))}`;
}

export function orderWeek(monday: string) {
  const sunday = new Date(`${monday}T00:00:00+08:00`);
  sunday.setUTCDate(sunday.getUTCDate() + 6);
  return `${orderDate(monday)}（一）– ${shortDate.format(sunday)}（日）`;
}
