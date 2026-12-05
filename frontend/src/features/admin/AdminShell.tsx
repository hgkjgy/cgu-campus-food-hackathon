import Link from "next/link";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import AdminSession from "./AdminSession";
import "./school-admin.css";

const pages = {
  applications: ["進駐申請審核", "申請審核", "審核", "M8 5H4v16h16V5h-4M8 3h8v4H8zM8 12h8m-8 4h5"],
  events: ["場次排程", "場次排程", "排程", "M3 5h18v16H3zM7 3v4m10-4v4M3 10h18m-13 5h3"],
  wishes: ["許願排行", "許願排行", "許願", "M20.4 5.8a5.2 5.2 0 0 0-8.4.9 5.2 5.2 0 0 0-8.4-.9C.5 9.7 4.4 14.1 12 20c7.6-5.9 11.5-10.3 8.4-14.2Z"],
} as const;
export default async function AdminShell({ section, demo, children }: { section: keyof typeof pages; demo: boolean; children: ReactNode }) {
  const title = pages[section][0];
  const suffix = demo ? "?demo=1" : "";
  const hasSessionCookie = !demo && (await cookies()).has("campusfood_session");
  return <div className="school-admin">
    <a className="skip" href="#admin-content">跳至主要內容</a>
    <div className="shell">
      <aside className="rail">
        <Link className="brand" href={"/admin/applications" + suffix}><span className="brand-mark">CGU</span><span className="brand-copy"><strong>校園餐車</strong><small>長庚大學 · 校方端</small></span></Link>
        <p className="rail-label">校方工作區</p>
        <nav className="menu" aria-label="校方主選單">
          {Object.entries(pages).map(([key, [, label, short, icon]]) => <Link key={key} href={"/admin/" + key + suffix} aria-label={label} aria-current={section === key ? "page" : undefined}>
            <svg className="icon" aria-hidden="true" viewBox="0 0 24 24"><path d={icon} /></svg>
            <span className="long">{label}</span><span className="short">{short}</span>
          </Link>)}
        </nav>
        <div className="account"><span className="account-mark" aria-hidden="true">校</span><div><strong>校方管理端</strong>
          {demo ? <small>展示模式</small> : hasSessionCookie ? <AdminSession /> : <small><Link href="/login">校方登入</Link></small>}
        </div></div>
      </aside>
      <div className="frame">
        <header className="topbar"><p className="crumb"><span>校方端</span><span aria-hidden="true">/</span><b>{title}</b></p>
          <details className="source"><summary>{demo ? "展示模式" : "校方連線"} ▾</summary><div className="source-body">
            <p>{demo ? "本頁使用範例資料，重新整理後還原。" : "使用已登入的校方帳號讀取資料。"}</p>
            <Link href={"/admin/" + section + (demo ? "" : "?demo=1")}>{demo ? "切換正式資料" : "查看展示資料"}</Link>
          </div></details>
        </header>
        <main id="admin-content" tabIndex={-1}><header className="page-head"><h1>{title}</h1></header>{children}</main>
        <footer>長庚大學 · 校園餐車管理平台</footer>
      </div>
    </div>
  </div>;
}
