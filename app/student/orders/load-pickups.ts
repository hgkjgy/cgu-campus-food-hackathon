"use server";

import { listStudentOrderCards } from "../../../backend/features/orders/orders";
import { getPageUser } from "../../../backend/shared/page-auth";
import { getDb } from "../../../backend/shared/db/client";

export async function loadStudentOrderCards() {
  const user = await getPageUser();
  if (user?.role !== "student") return [];
  return listStudentOrderCards(await getDb(), user);
}
