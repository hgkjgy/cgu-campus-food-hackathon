"use client";

import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { AppSidebar, UserAvatar, type SidebarNavGroup } from "../../shared/AppSidebar";
import { logoutSession } from "../../services/session";
import { getVendorProfile, updateVendorProfile, type VendorProfile } from "../../services/vendor-profile";
import "./vendor.css";

type VendorPage = "dashboard" | "applications" | "products" | "orders" | "help";
const VendorNameContext = createContext<string | undefined>(undefined);
const navGroups: SidebarNavGroup[] = [
  { label: "營運", items: [
    { href: "/vendor/dashboard", page: "dashboard", label: "總覽", icon: "總" },
    { href: "/vendor/applications", page: "applications", label: "進駐行事曆", icon: "日" },
  ] },
  { label: "商品與訂單", items: [
    { href: "/vendor/products", page: "products", label: "商品管理", icon: "菜" },
    { href: "/vendor/orders", page: "orders", label: "訂單管理", icon: "單" },
  ] },
];

type VendorShellProps = { children: ReactNode; activePage?: VendorPage };
export function VendorShell({ children, activePage = "applications" }: VendorShellProps) {
  const [profile, setProfile] = useState<VendorProfile | null>(null);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadProfile() {
    setLoading(true); setError("");
    try { const nextProfile = await getVendorProfile(); setProfile(nextProfile); setName(nextProfile.name); }
    catch (loadError) { setError(loadError instanceof Error ? loadError.message : "無法取得廠商資料。"); }
    finally { setLoading(false); }
  }
  useEffect(() => { void loadProfile(); }, []);

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try { const updatedProfile = await updateVendorProfile(name); setProfile(updatedProfile); setName(updatedProfile.name); setEditing(false); setNotice("餐車名稱已儲存。"); }
    catch (saveError) { setError(saveError instanceof Error ? saveError.message : "無法儲存餐車名稱。"); }
    finally { setSaving(false); }
  }

  const account = <div className="vendor-account-wrap">
    <button className="vendor-account-button" type="button" aria-expanded={accountMenuOpen} aria-busy={loading && !profile} onClick={() => setAccountMenuOpen(open => !open)}>
      <UserAvatar />
      <span className="vendor-account-copy">{profile
        ? <><strong>{profile.name}</strong><small>餐車帳號</small></>
        : loading ? <><strong>讀取帳號中…</strong><small>廠商帳號</small></>
          : <><strong>尚未登入</strong><small>請先登入</small></>}</span>
      <span className="vendor-account-chevron" aria-hidden="true">⌄</span>
    </button>
    {accountMenuOpen && <div className="vendor-account-menu" role="menu">
      <button type="button" role="menuitem" onClick={() => { setAccountMenuOpen(false); setNotice(""); setEditing(true); }} disabled={!profile}><span aria-hidden="true">設</span>設定</button>
      <button type="button" role="menuitem" onClick={() => { setAccountMenuOpen(false); void logoutSession().then(() => window.location.replace("/login"), () => setError("登出失敗，請再試一次。")); }}><span aria-hidden="true">出</span>登出</button>
    </div>}
  </div>;

  return <div className="app-shell vendor-shell">
    <AppSidebar brandHref="/vendor/dashboard" brandSubtitle="廠商工作台" navGroups={navGroups} activePage={activePage}
      footer={<div className="vendor-sidebar-foot"><Link className={`side-link ${activePage === "help" ? "is-active" : ""}`} href="/vendor/help" aria-current={activePage === "help" ? "page" : undefined}><span className="side-link-icon" aria-hidden="true">?</span><span>使用說明</span>{activePage === "help" ? <span className="side-link-dot" /> : null}</Link></div>}
      account={account} />
    <main className="main-content">
      <header className="topbar"><div className="breadcrumb"><span>校園餐車</span><span aria-hidden="true">/</span><strong>廠商工作台</strong></div></header>
      {error && <div className="vendor-alert" role="alert"><span>{error}</span><button className="btn btn-outline" type="button" onClick={() => void loadProfile()}>重新載入</button></div>}
      {notice && <p className="vendor-success" role="status">{notice}</p>}
      <VendorNameContext.Provider value={profile?.name}>
        {children}
      </VendorNameContext.Provider>
      <footer className="app-footer"><span>校園餐車進駐與預訂平台</span><span>廠商工作台</span></footer>
    </main>
    {editing && profile && <div className="vendor-modal-backdrop"><section className="vendor-modal" role="dialog" aria-modal="true" aria-labelledby="vendor-profile-title"><button className="vendor-modal-close" type="button" aria-label="關閉" onClick={() => setEditing(false)}>×</button><p className="eyebrow">餐車資料</p><h2 id="vendor-profile-title">編輯餐車名稱</h2><form onSubmit={saveName}><label htmlFor="vendor-name">餐車名稱<input id="vendor-name" value={name} onChange={(event) => setName(event.target.value)} autoFocus /></label>{error && <p className="vendor-form-error" role="alert">{error}</p>}<div className="vendor-modal-actions"><button className="btn btn-outline" type="button" onClick={() => setEditing(false)}>取消</button><button className="btn btn-primary" type="submit" disabled={saving}>{saving ? "儲存中…" : "確認"}</button></div></form></section></div>}
  </div>;
}

export function VendorGreeting() {
  const vendorName = useContext(VendorNameContext);
  return <h1>{vendorName ? `午安，${vendorName}！` : "廠商總覽"}</h1>;
}
