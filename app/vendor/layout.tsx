import type { ReactNode } from "react";
import { requirePageRole } from "../../backend/shared/page-auth";

export default async function VendorLayout({ children }: { children: ReactNode }) {
  await requirePageRole("vendor", "/login");
  return children;
}
