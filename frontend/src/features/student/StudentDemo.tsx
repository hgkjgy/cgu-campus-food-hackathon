"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { logoutSession } from "../../services/session";
import { blankNomination, currentRound, type Nomination, type NominationDraft } from "./student-demo";

const StudentDemoContext = createContext<ReturnType<typeof useDemoState> | null>(null);

type Cart = { quantities: Record<string, number>; confirmed: boolean };
const emptyCart: Cart = { quantities: {}, confirmed: false };

function useDemoState(initialStudent: string) {
  const [student, setStudent] = useState(initialStudent);
  const [truckVote, setTruckVote] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<Nomination[]>(currentRound.candidates);
  const [nomination, setNomination] = useState<NominationDraft>(blankNomination);
  const [carts, setCarts] = useState<Record<string, Cart>>({});

  function changeTruck(id: string) {
    setTruckVote(vote => vote === id ? null : id);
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

  async function signOut() {
    await logoutSession();
    setStudent("");
    setCarts({});
    setNomination(blankNomination);
  }

  return {
    student, signOut, truckVote,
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

export function studentLoginHref(returnTo?: string) {
  const query = new URLSearchParams({ role: "student" });
  if (returnTo) query.set("returnTo", returnTo);
  return "/login?" + query;
}

export function useStudentAction() {
  const { student } = useStudentDemo();
  const router = useRouter();
  return (returnTo: string, action: () => void) => {
    if (student) action();
    else router.push(studentLoginHref(returnTo));
  };
}
