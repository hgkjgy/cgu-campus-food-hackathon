import type { Metadata } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { isOrderDevelopmentAuthEnabled, orderTestAccounts, orderTestSessionCookie } from "../backend/shared/auth";
import { StudentDemoProvider } from "../frontend/src/features/student/StudentDemo";
import "../frontend/src/shared/tokens.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "長庚校園餐車｜學生端展示稿",
  description: "長庚大學校園餐車平台學生端介面展示稿",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const orderTestSession = isOrderDevelopmentAuthEnabled()
    ? { cookieName: orderTestSessionCookie, accounts: orderTestAccounts.map(({ email, sessionId }) => ({ email, sessionId })) }
    : null;
  const sessionId = orderTestSession ? (await cookies()).get(orderTestSessionCookie)?.value : undefined;
  const initialStudent = orderTestAccounts.find(account => account.sessionId === sessionId)?.email ?? "";
  return (
    <html lang="zh-Hant">
      <body className="app-body"><StudentDemoProvider initialStudent={initialStudent} orderTestSession={orderTestSession}>{children}</StudentDemoProvider></body>
    </html>
  );
}
