"use server";

import { listStudentOrderPickups } from "../../../backend/features/orders/orders";
import { getPageUser } from "../../../backend/shared/page-auth";
import { getDb } from "../../../backend/shared/db/client";

export async function loadStudentOrderPickups() {
  const user = await getPageUser();
  if (user?.role !== "student") return [];
  return listStudentOrderPickups(await getDb(), user.id);
}
