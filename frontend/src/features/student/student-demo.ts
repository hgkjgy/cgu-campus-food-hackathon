export const wishCategories = [
  { id: "category_001", name: "飯盒", count: 15, examples: "雞排便當、烤魚餐盒", illustration: "bento" },
  { id: "category_002", name: "麵食", count: 24, examples: "拉麵、義大利麵", illustration: "noodles" },
  { id: "category_003", name: "小吃炸物", count: 17, examples: "鹽酥雞、地瓜薯條", illustration: "snacks" },
  { id: "category_004", name: "飲料", count: 9, examples: "珍珠奶茶、手沖咖啡", illustration: "drinks" },
  { id: "category_005", name: "甜點", count: 12, examples: "手工布丁、草莓蛋糕", illustration: "dessert" },
  { id: "category_006", name: "蔬食", count: 18, examples: "香菇飯盒、時蔬沙拉", illustration: "vegetables" },
];

// 菜色人氣榜：依支持人數（展示基數 votes 加上已支持的學生）由高到低取前幾名；同票維持提案陣列的順序。
export function rankDishes<T extends { votes: number; supporters: readonly string[] }>(dishes: readonly T[], limit = 10) {
  return dishes.map(dish => ({ ...dish, support: dish.votes + dish.supporters.length }))
    .sort((a, b) => b.support - a.support).slice(0, limit);
}

export type NominationDraft = {
  name: string;
  specialty: string;
  reason: string;
  website: string;
  publicPhone: string;
  contactName: string;
  contactPhone: string;
};

export type Nomination = Pick<NominationDraft, "name" | "specialty" | "reason" | "website" | "publicPhone"> & {
  id: string;
  votes: number;
  photo?: string;
};

export const blankNomination: NominationDraft = {
  name: "", specialty: "", reason: "", website: "", publicPhone: "", contactName: "", contactPhone: "",
};

export const currentRound = {
  label: "12 月餐車提名",
  deadline: "2026/12/31 23:59",
  candidates: [
    {
      id: "basil-pasta", name: "羅勒義麵號", specialty: "青醬義大利麵", votes: 32,
      reason: "在市集吃過現打的羅勒青醬，希望午休也能吃到。",
      photo: "/images/student/signature-pesto.webp", website: "", publicPhone: "",
    },
    {
      id: "paper-bento", name: "日光餐盒", specialty: "香酥雞排飯盒", votes: 25,
      reason: "紙盒外帶方便，雞排和青菜份量剛好，適合帶回系館吃。",
      photo: "/images/student/signature-bento.webp", website: "", publicPhone: "",
    },
  ] satisfies Nomination[],
};

export const previousRound = {
  label: "11 月餐車提名",
  candidates: [
    { id: "slow-taco", name: "慢慢捲餅", specialty: "香料雞肉捲餅", reason: "上完課想吃方便帶走的熱食。", votes: 46, website: "", publicPhone: "" },
    { id: "little-dessert", name: "小巷甜點車", specialty: "焦糖布丁", reason: "想在下午有一份小甜點。", votes: 31, website: "", publicPhone: "" },
  ] satisfies Nomination[],
};

export function rankCandidates(candidates: Nomination[], votedId: string | null = null) {
  return candidates.map(candidate => ({
    ...candidate, votes: candidate.votes + Number(candidate.id === votedId),
  })).sort((a, b) => b.votes - a.votes);
}

export function findWinners(candidates: Nomination[]) {
  const ranked = rankCandidates(candidates);
  const highest = ranked[0]?.votes ?? 0;
  return highest > 0 ? ranked.filter(candidate => candidate.votes === highest) : [];
}

function canonicalWebsite(website: string) {
  if (!website) return "";
  const url = new URL(website);
  return url.hostname.replace(/^www\./, "") + url.pathname.replace(/\/+$/, "").toLowerCase();
}

export function findDuplicate(candidates: Nomination[], draft: NominationDraft) {
  const key = (name: string) => name.normalize("NFKC").toLowerCase().replace(/\s/g, "");
  const website = canonicalWebsite(draft.website);
  return candidates.find(candidate => (
    key(candidate.name) === key(draft.name) ||
    (website && website === canonicalWebsite(candidate.website))
  ));
}

export function validateNomination(draft: NominationDraft) {
  if (!draft.name || !draft.specialty || !draft.reason) return "請填寫餐車名稱、招牌菜或類別，以及推薦理由。";
  if (!draft.website && !draft.publicPhone) return "請至少提供官方社群網址或公開營業電話。";
  if (draft.website) {
    try {
      const url = new URL(draft.website);
      if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return "請輸入有效的官方社群網址。";
    } catch {
      return "請輸入有效的官方社群網址。";
    }
  }
  if ([draft.publicPhone, draft.contactPhone].some(phone => phone && !/^\+?[\d\s()-]{7,25}$/.test(phone))) {
    return "電話請輸入數字，可加上國碼、空白、括號或連字號。";
  }
  return "";
}
