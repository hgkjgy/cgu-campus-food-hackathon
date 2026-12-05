export const pickupStages = {
  accepted: { label: "已接單", message: "餐車已確認你的預訂" },
  preparing: { label: "準備中", message: "餐車正在準備你的餐點" },
  ready: { label: "可取餐", message: "餐點已備好，可以去取餐了" },
  collected: { label: "已取餐", message: "餐點已領取" },
} as const;

type OrderItem = { name: string; unit_price: number; quantity: number };
type OrderReview = { rating: number; comment: string };

export type DemoOrder = {
  id: string;
  truck_name: string;
  photo: string;
  created_at: string;
  items: readonly OrderItem[];
  pickup_number: string;
  pickup_date: string;
  pickup_slot: string;
  pickup_location: string;
} & (
  | { stage: "accepted" | "preparing" | "ready" }
  | { stage: "collected"; collected_at: string; review?: OrderReview }
);

// 校方 PR #17 的出攤預覽時段，供展示訂單使用。
const lunch = "午餐 11:00–13:00";
const dinner = "晚間 19:00–23:00";
const bento = "/images/student/signature-bento.webp";
const pasta = "/images/student/signature-pesto.webp";

// 固定展示日期，讓每次預覽都有本週與歷史訂單可看。
export const orderDemoDate = "2026-12-04";

const demoOrders: DemoOrder[] = [
  {
    id: "CGU-1204-027", truck_name: "測試餐車甲", photo: bento, stage: "ready",
    created_at: "2026-12-04T10:38:00+08:00", pickup_number: "A027", pickup_date: orderDemoDate,
    pickup_slot: lunch, pickup_location: "工院",
    items: [{ name: "招牌餐盒", unit_price: 80, quantity: 1 }, { name: "特製餐盒", unit_price: 100, quantity: 1 }],
  },
  {
    id: "CGU-1204-024", truck_name: "羅勒義麵號", photo: pasta, stage: "preparing",
    created_at: "2026-12-04T10:20:00+08:00", pickup_number: "B024", pickup_date: orderDemoDate,
    pickup_slot: lunch, pickup_location: "管院",
    items: [{ name: "青醬義大利麵", unit_price: 90, quantity: 2 }],
  },
  {
    id: "CGU-1204-012", truck_name: "炭火街角", photo: "/images/student/bento-2.webp", stage: "collected",
    created_at: "2026-12-04T09:40:00+08:00", pickup_number: "A012", pickup_date: orderDemoDate,
    pickup_slot: lunch, pickup_location: "工院", collected_at: "2026-12-04T11:48:00+08:00",
    items: [{ name: "炙烤鯖魚飯", unit_price: 115, quantity: 1 }],
  },
  {
    id: "CGU-1202-013", truck_name: "羅勒義麵號", photo: pasta, stage: "collected",
    created_at: "2026-12-02T10:16:00+08:00", pickup_number: "B013", pickup_date: "2026-12-02",
    pickup_slot: lunch, pickup_location: "管院", collected_at: "2026-12-02T12:26:00+08:00",
    items: [{ name: "青醬義大利麵", unit_price: 90, quantity: 1 }],
    review: { rating: 5, comment: "取餐很快，青醬香氣很足。" },
  },
  {
    id: "CGU-1129-016", truck_name: "小田園蔬食車", photo: "/images/student/bento-3.webp", stage: "accepted",
    created_at: "2026-11-29T18:10:00+08:00", pickup_number: "C016", pickup_date: orderDemoDate,
    pickup_slot: dinner, pickup_location: "明德樓",
    items: [{ name: "田園豆腐餐盒", unit_price: 85, quantity: 1 }],
  },
  {
    id: "CGU-1127-021", truck_name: "測試餐車甲", photo: bento, stage: "collected",
    created_at: "2026-11-27T09:50:00+08:00", pickup_number: "A021", pickup_date: "2026-11-27",
    pickup_slot: lunch, pickup_location: "工院", collected_at: "2026-11-27T12:05:00+08:00",
    items: [{ name: "招牌餐盒", unit_price: 80, quantity: 1 }],
    review: { rating: 4, comment: "取餐動線很清楚，餐盒份量剛好。" },
  },
  {
    id: "CGU-1120-009", truck_name: "羅勒義麵號", photo: pasta, stage: "collected",
    created_at: "2026-11-20T09:52:00+08:00", pickup_number: "B009", pickup_date: "2026-11-20",
    pickup_slot: lunch, pickup_location: "管院", collected_at: "2026-11-20T12:10:00+08:00",
    items: [{ name: "番茄蔬菜麵", unit_price: 85, quantity: 2 }],
  },
];

// 展示時間戳皆以臺北時間編寫，週界只需計算當地曆日。
function mondayOf(taipeiDate: string) {
  const day = new Date(`${taipeiDate}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}

export const demoWeekStart = mondayOf(orderDemoDate);

const ordersByWeek = new Map<string, DemoOrder[]>();
for (const order of demoOrders.sort((first, second) => second.created_at.localeCompare(first.created_at))) {
  const week = mondayOf(order.created_at.slice(0, 10));
  const orders = ordersByWeek.get(week) ?? [];
  orders.push(order);
  ordersByWeek.set(week, orders);
}

export const currentOrders = ordersByWeek.get(demoWeekStart) ?? [];
export const pastOrderWeeks = [...ordersByWeek].filter(([week]) => week < demoWeekStart);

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
