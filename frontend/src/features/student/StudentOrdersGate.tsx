"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { studentLoginHref, useStudentDemo } from "./StudentDemo";

export function StudentOrdersGate({ children, returnTo }: { children: ReactNode; returnTo: string }) {
  const { student } = useStudentDemo();
  const router = useRouter();
  const href = studentLoginHref(returnTo);

  useEffect(() => {
    if (!student) router.replace(href);
  }, [student, router, href]);

  return student ? children : <p>查看訂單前，請先<Link href={href}>登入展示帳號</Link>。</p>;
}
