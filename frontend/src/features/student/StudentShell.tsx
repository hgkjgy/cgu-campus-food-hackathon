"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useStudentDemo } from "./StudentDemo";
import { AppSidebar, UserAvatar, type SidebarNavGroup } from "../../shared/AppSidebar";
import "./student-preview.css";

type StudentPage = "calendar" | "wishes" | "orders" | "account";

type StudentShellProps = {
  activePage: StudentPage;
  campusPreview?: boolean;
  usesSharedSession?: boolean;
  children: ReactNode;
};

const navItems = [
  { page: "calendar", label: "餐車行事曆", href: "/student/calendar", icon: "▦" },
  { page: "wishes", label: "校園許願池", href: "/student/wishes", icon: "♡" },
  { page: "orders", label: "我的訂單", href: "/student/orders", icon: "✓" },
] as const;
const navGroups: SidebarNavGroup[] = [{ label: "學生功能", items: navItems }];

export function StudentShell({ activePage, children, campusPreview = false, usesSharedSession = false }: StudentShellProps) {
  const { student, signOut } = useStudentDemo();
  const router = useRouter();
  return (
    <div className={campusPreview ? "app-shell campus-calendar" : "app-shell"}>
      <AppSidebar brandHref="/" brandSubtitle="學生端" navGroups={navGroups} activePage={activePage}
        notice={<div className="campus-note"><span className="note-icon" aria-hidden="true">✦</span><div><strong>長庚校園限定</strong><p>餐車資訊與預訂集中在這裡</p></div></div>}
        account={!usesSharedSession && <div className="student-profile"><UserAvatar /><span><strong>{student ? "展示學生" : "學生帳號"}</strong><small>{student ? "模擬已驗證" : "尚未登入"}</small></span></div>} />
      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb"><span>長庚校園餐車</span><span aria-hidden="true">/</span><strong>學生端</strong></div>
          <div className="topbar-actions">
            <span className="demo-badge">{usesSharedSession ? "API 共測模式" : "C 部分 UI 展示稿"}</span>
            {!usesSharedSession && (student ? <button className="student-account-link" type="button" onClick={() => { signOut(); router.replace("/student/calendar"); }}>登出</button>
              : <Link className="student-account-link" href={activePage === "account" ? "/student/login" : "/student/intro"}>學生登入</Link>)}
          </div>
        </header>
        {children}
        {campusPreview ? (
          <footer className="campus-footer">
            <div className="campus-footer-info">
              <strong>長庚校園餐車</strong>
              <nav aria-label="頁尾導覽">
                {navItems.map((item) => <Link key={item.page} href={item.href}>{item.label}</Link>)}
              </nav>
              <small>學生端展示介面 · 2026</small>
            </div>
            <div className="campus-footer-art" aria-hidden="true" />
          </footer>
        ) : (
          <footer className="app-footer"><span>長庚大學校園餐車平台</span><span>學生端展示介面 · 2026</span></footer>
        )}
      </main>
    </div>
  );
}
