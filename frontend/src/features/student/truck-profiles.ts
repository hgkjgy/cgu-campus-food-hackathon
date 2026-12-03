export type TruckProfile = {
  slug: string;
  name: string;
  category: string;
  location: string;
  photoClass: string;
  photoDescription: string;
  signature: string;
  signaturePhoto: string;
  description: string;
  menu: { name: string; unit_price: number; description: string; photo: string }[];
  reviews: { id: string; rating: number; comment: string; created_at: string }[];
  eventId?: string;
};

// 學生端設計稿使用的公開展示內容，供卡片與詳情頁共用。
export const trucks: TruckProfile[] = [
  {
    slug: "vendor_001", name: "測試餐車甲", category: "午餐 11:00–14:00", location: "測試餐車場地",
    photoClass: "", photoDescription: "校園林蔭道上的橘黃色餐車", signature: "招牌餐盒",
    signaturePhoto: "/images/student/signature-bento.webp", description: "香酥雞排切片，搭配白飯與季節時蔬，以長方形紙盒盛裝。",
    menu: [
      { name: "招牌餐盒", unit_price: 80, description: "香酥切片雞排，搭配季節時蔬。", photo: "/images/student/signature-bento.webp" },
      { name: "特製餐盒", unit_price: 100, description: "醬滷嫩雞與滷蛋，拌飯剛剛好。", photo: "/images/student/bento-0.webp" },
      { name: "薑汁豬肉餐盒", unit_price: 95, description: "薑汁豬肉薄片，搭配清甜洋蔥。", photo: "/images/student/bento-1.webp" },
      { name: "味噌烤魚餐盒", unit_price: 110, description: "味噌烤鯖魚，配南瓜與青菜。", photo: "/images/student/bento-2.webp" },
      { name: "杏鮑菇蔬食餐盒", unit_price: 85, description: "乾煎杏鮑菇、豆腐與雙色花椰菜。", photo: "/images/student/bento-3.webp" },
    ],
    reviews: [
      { id: "box-1", rating: 5, comment: "雞排剛拿到還很酥，搭青菜吃剛剛好。", created_at: "2026-12-05T12:35:00+08:00" },
      { id: "box-2", rating: 4, comment: "薑汁豬肉很下飯，希望醬汁能另外裝。", created_at: "2026-12-05T11:34:00+08:00" },
      { id: "box-3", rating: 5, comment: "烤魚有淡淡的味噌香，午休取餐也很快。", created_at: "2026-12-05T11:33:00+08:00" },
      { id: "box-4", rating: 5, comment: "菇菇有咬勁，蔬食餐盒一份吃得飽。", created_at: "2026-12-04T12:32:00+08:00" },
      { id: "box-5", rating: 4, comment: "特製餐盒的雞肉很嫩，飯量對我來說稍多。", created_at: "2026-12-04T11:31:00+08:00" },
      { id: "box-6", rating: 5, comment: "取餐很順利，餐點份量剛好。", created_at: "2026-12-04T11:30:00+08:00" },
    ],
    eventId: "event_001",
  },
  {
    slug: "basil-pasta", name: "羅勒義麵號", category: "義式輕食", location: "尚未安排進駐",
    photoClass: "pasta-truck-photo", photoDescription: "薄荷綠義麵餐車", signature: "青醬義大利麵",
    signaturePhoto: "/images/student/signature-pesto.webp", description: "羅勒青醬拌上細麵，以新鮮羅勒葉和起司收尾。",
    menu: [
      { name: "青醬義大利麵", unit_price: 90, description: "羅勒青醬拌細麵，撒上起司。", photo: "/images/student/signature-pesto.webp" },
      { name: "番茄蔬菜麵", unit_price: 85, description: "番茄紅醬搭配花椰菜與甜椒。", photo: "/images/student/pasta-0.webp" },
      { name: "蒜香菇菇麵", unit_price: 90, description: "炒香蘑菇與蒜片，拌入寬麵。", photo: "/images/student/pasta-1.webp" },
      { name: "白醬雞肉麵", unit_price: 100, description: "炙烤雞肉與筆管麵裹上奶香白醬。", photo: "/images/student/pasta-2.webp" },
      { name: "辣味茄汁筆管麵", unit_price: 95, description: "香辣茄汁與辣椒碎，拌入筆管麵。", photo: "/images/student/pasta-3.webp" },
    ],
    reviews: [
      { id: "basil-1", rating: 5, comment: "青醬的羅勒香很明顯，麵條也有彈性。", created_at: "2026-12-05T12:35:00+08:00" },
      { id: "basil-2", rating: 4, comment: "番茄蔬菜麵偏酸，喜歡清爽口味的人會愛。", created_at: "2026-12-05T11:34:00+08:00" },
      { id: "basil-3", rating: 5, comment: "白醬雞肉麵濃郁，帶回系館吃還是熱的。", created_at: "2026-12-05T11:33:00+08:00" },
      { id: "basil-4", rating: 4, comment: "蒜香菇菇麵很香，如果菇再多一點會更好。", created_at: "2026-12-04T12:32:00+08:00" },
      { id: "basil-5", rating: 5, comment: "辣味筆管麵是舒服的小辣，醬汁很入味。", created_at: "2026-12-04T11:31:00+08:00" },
      { id: "basil-6", rating: 5, comment: "取餐時店員有核對餐點，趕課也來得及。", created_at: "2026-12-04T11:30:00+08:00" },
    ],
  },
];

export function averageRating(truck: TruckProfile) {
  if (!truck.reviews.length) return "尚無評分";
  return (truck.reviews.reduce((sum, review) => sum + review.rating, 0) / truck.reviews.length).toFixed(1);
}
