"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { blankNomination, currentRound, type Nomination, type NominationDraft } from "./student-demo";

const StudentDemoContext = createContext<ReturnType<typeof useDemoState> | null>(null);

type Cart = { quantities: Record<string, number>; confirmed: boolean };
type OrderTestSession = { cookieName: string; accounts: { email: string; sessionId: string }[] };
const emptyCart: Cart = { quantities: {}, confirmed: false };

const emptyDish = { name: "", photo: "", budget: "", meal: "", note: "", illustration: "bento" };
const seedDishes = [
  { ...emptyDish, name: "香酥雞排便當", photo: "/images/student/signature-bento.webp", budget: "80–100 元", meal: "午餐", note: "中午兩堂課之間，希望能直接帶走。", votes: 12 },
  { ...emptyDish, name: "羅勒青醬義大利麵", photo: "/images/student/signature-pesto.webp", budget: "101–120 元", meal: "晚餐", note: "社團練習後想吃熱的，也希望可以加麵。", votes: 8 },
  { ...emptyDish, name: "鮮奶茶", illustration: "drinks", budget: "60 元以下", meal: "下午茶", note: "下午想和同學一起買，希望能選無糖。", votes: 6 },
].map(item => ({ ...item, supporters: [] as string[] }));

function useDemoState(initialStudent: string, orderTestSession: OrderTestSession | null) {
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
    setDishIdeas(items => [{ ...dishDraft, name, votes: 0, supporters: [student] }, ...items]);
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

  function signIn(email: string) {
    if (orderTestSession) {
      const account = orderTestSession.accounts.find(account => account.email === email);
      document.cookie = account
        ? `${orderTestSession.cookieName}=${account.sessionId}; Path=/; SameSite=Lax`
        : `${orderTestSession.cookieName}=; Path=/; SameSite=Lax; Max-Age=0`;
      if (account) document.cookie = "vendor_session=; Path=/; SameSite=Lax; Max-Age=0";
    }
    setStudent(email);
    setPendingEmail("");
  }

  function signOut() {
    if (orderTestSession) {
      document.cookie = `${orderTestSession.cookieName}=; Path=/; SameSite=Lax; Max-Age=0`;
    }
    setStudent("");
    setPendingEmail("");
    setCarts({});
    setDishDraft(emptyDish);
    setNomination(blankNomination);
  }

  return {
    student, orderTestEmails: orderTestSession?.accounts.map(account => account.email),
    pendingEmail, setPendingEmail, signIn, signOut, categoryVotes, changeCategory, truckVote,
    dishIdeas, dishDraft, setDishDraft, suggestDish, supportDish,
    changeTruck, candidates, nomination, setNomination, addNomination, updateCart,
    cartFor: (slug: string) => carts[slug] ?? emptyCart,
  };
}

export function StudentDemoProvider({ children, initialStudent, orderTestSession }: {
  children: ReactNode;
  initialStudent: string;
  orderTestSession: OrderTestSession | null;
}) {
  return <StudentDemoContext.Provider value={useDemoState(initialStudent, orderTestSession)}>{children}</StudentDemoContext.Provider>;
}

export function useStudentDemo() {
  const state = useContext(StudentDemoContext);
  if (!state) throw new Error("StudentDemoProvider is missing");
  return state;
}

export function studentLoginHref(returnTo: string) {
  return "/student/login?returnTo=" + encodeURIComponent(returnTo);
}

export function useStudentAction() {
  const { student } = useStudentDemo();
  const router = useRouter();
  return (returnTo: string, action: () => void) => {
    if (student) action();
    else router.push(studentLoginHref(returnTo));
  };
}
