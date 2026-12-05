import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getPageUser } from "../backend/shared/page-auth";
import { StudentDemoProvider } from "../frontend/src/features/student/StudentDemo";
import "../frontend/src/shared/tokens.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "長庚校園餐車｜學生端展示稿",
  description: "長庚大學校園餐車平台學生端介面展示稿",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const user = await getPageUser().catch(() => null);
  const initialStudent = user?.role === "student" ? user.id : "";
  return (
    <html lang="zh-Hant">
      <body className="app-body"><StudentDemoProvider initialStudent={initialStudent}>{children}</StudentDemoProvider></body>
    </html>
  );
}
