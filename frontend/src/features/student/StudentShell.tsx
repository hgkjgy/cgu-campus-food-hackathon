"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useStudentDemo } from "./StudentDemo";
import "./student-preview.css";

type StudentPage = "calendar" | "wishes" | "orders" | "account";

type StudentShellProps = {
  activePage: StudentPage;
  campusPreview?: boolean;
  children: ReactNode;
};

const navItems = [
  { key: "calendar", label: "餐車行事曆", href: "/student/calendar", icon: "▦" },
  { key: "wishes", label: "校園許願池", href: "/student/wishes", icon: "♡" },
  { key: "orders", label: "我的訂單", href: "/student/orders", icon: "✓" },
] as const;

export function StudentShell({ activePage, children, campusPreview = false }: StudentShellProps) {
  const { student, signOut } = useStudentDemo();
  const router = useRouter();
  return (
    <div className={campusPreview ? "app-shell campus-calendar" : "app-shell"}>
      <aside className="sidebar">
        <Link className="brand" href="/">
          <span className="brand-mark" aria-hidden="true">CGU</span>
          <span><strong>校園餐車</strong><small>學生端</small></span>
        </Link>
        <div className="sidebar-rule" />
        <p className="nav-label">學生功能</p>
        <nav className="side-nav" aria-label="學生端主選單">
          {navItems.map((item) => (
            <Link className={`side-link ${activePage === item.key ? "is-active" : ""}`} href={item.href} key={item.key} aria-current={activePage === item.key ? "page" : undefined}>
              <span className="side-link-icon" aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
              {activePage === item.key ? <span className="side-link-dot" /> : null}
            </Link>
          ))}
        </nav>
        <div className="sidebar-spacer" />
        <div className="campus-note">
          <span className="note-icon" aria-hidden="true">✦</span>
          <div><strong>長庚校園限定</strong><p>餐車資訊與預訂集中在這裡</p></div>
        </div>
        <div className="student-profile">
          <span className="avatar" aria-hidden="true">學</span>
          <span><strong>{student ? "展示學生" : "學生帳號"}</strong><small>{student ? "模擬已驗證" : "尚未登入"}</small></span>
        </div>
      </aside>
      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb"><span>長庚校園餐車</span><span aria-hidden="true">/</span><strong>學生端</strong></div>
          <div className="topbar-actions">
            <span className="demo-badge">C 部分 UI 展示稿</span>
            {student ? <button className="student-account-link" type="button" onClick={() => { signOut(); router.replace("/student/calendar"); }}>登出</button>
              : <Link className="student-account-link" href="/student/login">學生登入</Link>}
          </div>
        </header>
        {children}
        {campusPreview ? (
          <footer className="campus-footer">
            <div className="campus-footer-info">
              <strong>長庚校園餐車</strong>
              <nav aria-label="頁尾導覽">
                {navItems.map((item) => <Link key={item.key} href={item.href}>{item.label}</Link>)}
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
