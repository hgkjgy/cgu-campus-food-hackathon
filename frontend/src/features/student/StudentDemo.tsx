"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { logoutSession } from "../../services/session";
import { blankNomination, currentRound, type Nomination, type NominationDraft } from "./student-demo";

const StudentDemoContext = createContext<ReturnType<typeof useDemoState> | null>(null);

type Cart = { quantities: Record<string, number>; confirmed: boolean };
const emptyCart: Cart = { quantities: {}, confirmed: false };

const emptyDish = { name: "", photo: "", budget: "", meal: "", note: "", illustration: "bento" };
const seedDishes = [
  { ...emptyDish, name: "香酥雞排便當", photo: "/images/student/signature-bento.webp", budget: "80–100 元", meal: "午餐", note: "中午兩堂課之間，希望能直接帶走。", votes: 12 },
  { ...emptyDish, name: "羅勒青醬義大利麵", photo: "/images/student/signature-pesto.webp", budget: "101–120 元", meal: "晚餐", note: "社團練習後想吃熱的，也希望可以加麵。", votes: 8 },
  { ...emptyDish, name: "鮮奶茶", illustration: "drinks", budget: "60 元以下", meal: "下午茶", note: "下午想和同學一起買，希望能選無糖。", votes: 6 },
].map((item, index) => ({ ...item, id: "dish_" + String(index + 1).padStart(3, "0"), supporters: [] as string[] }));

function useDemoState(initialStudent: string) {
  const [student, setStudent] = useState(initialStudent);
  const [pendingEmail, setPendingEmail] = useState("");
  const [categoryVotes, setCategoryVotes] = useState<string[]>([]);
  const [dishIdeas, setDishIdeas] = useState(seedDishes);
  const [dishDraft, setDishDraft] = useState(emptyDish);
  const [truckVote, setTruckVote] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<Nomination[]>(currentRound.candidates);
  const [nomination, setNomination] = useState<NominationDraft>(blankNomination);
  const [carts, setCarts] = useState<Record<string, Cart>>({});

  function changeCategory(id: string) {
    setCategoryVotes(votes => votes.includes(id) ? votes.filter(vote => vote !== id) : [...votes, id]);
  }

  function changeTruck(id: string) {
    setTruckVote(vote => vote === id ? null : id);
  }

  function suggestDish(name: string) {
    const id = crypto.randomUUID();
    setDishIdeas(items => [{ ...dishDraft, id, name, votes: 0, supporters: [student] }, ...items]);
    setDishDraft(emptyDish);
  }

  function supportDish(name: string) {
    setDishIdeas(items => items.map(item => item.name !== name ? item : {
      ...item, supporters: item.supporters.includes(student)
        ? item.supporters.filter(email => email !== student) : [...item.supporters, student],
    }));
  }

  function addNomination(draft: NominationDraft) {
    const { name, specialty, reason, website, publicPhone } = draft;
    const id = crypto.randomUUID();
    setCandidates(items => [...items, { id, name, specialty, reason, website, publicPhone, votes: 0 }]);
    setNomination(blankNomination);
    return id;
  }

  function updateCart(slug: string, update: (cart: Cart) => Cart) {
    setCarts(previous => ({ ...previous, [slug]: update(previous[slug] ?? emptyCart) }));
  }

  // 只記錄畫面狀態；呼叫前必須已經由 POST /api/auth/login 取得學生身分。
  function signIn(studentId: string) {
    setStudent(studentId);
    setPendingEmail("");
  }

  async function signOut() {
    await logoutSession();
    setStudent("");
    setPendingEmail("");
    setCarts({});
    setDishDraft(emptyDish);
    setNomination(blankNomination);
  }

  return {
    student, pendingEmail, setPendingEmail, signIn, signOut, categoryVotes, changeCategory, truckVote,
    dishIdeas, dishDraft, setDishDraft, suggestDish, supportDish,
    changeTruck, candidates, nomination, setNomination, addNomination, updateCart,
    cartFor: (slug: string) => carts[slug] ?? emptyCart,
  };
}

export function StudentDemoProvider({ children, initialStudent }: {
  children: ReactNode;
  initialStudent: string;
}) {
  return <StudentDemoContext.Provider value={useDemoState(initialStudent)}>{children}</StudentDemoContext.Provider>;
}

export function useStudentDemo() {
  const state = useContext(StudentDemoContext);
  if (!state) throw new Error("StudentDemoProvider is missing");
  return state;
}

export function studentLoginHref(returnTo: string) {
  return "/login?" + new URLSearchParams({ role: "student", returnTo });
}

export function useStudentAction() {
  const { student } = useStudentDemo();
  const router = useRouter();
  return (returnTo: string, action: () => void) => {
    if (student) action();
    else router.push(studentLoginHref(returnTo));
  };
}
