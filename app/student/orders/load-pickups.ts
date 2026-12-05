"use server";

import { cookies } from "next/headers";
import { listStudentOrderPickups } from "../../../backend/features/orders/orders";
import { getOrderDevelopmentUser } from "../../../backend/shared/auth";
import { getDb } from "../../../backend/shared/db/client";

export async function loadStudentOrderPickups() {
  const user = getOrderDevelopmentUser(await cookies());
  if (user?.role !== "student") return [];
  return listStudentOrderPickups(await getDb(), user.id);
}
