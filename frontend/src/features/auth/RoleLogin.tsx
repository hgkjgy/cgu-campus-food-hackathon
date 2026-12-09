"use client";

import { useState, type FormEvent, type KeyboardEvent } from "react";
import { loginWithPassword, roleHomes } from "../../services/session";
import { StudentEntryIntro } from "../student/StudentEntryIntro";
import { AdminLoginForm } from "./AdminAccess";
import "./role-login.css";

type Role = "student" | "vendor" | "admin";
type RoleCopy = { label: string; title: string; description: string; icon: string };

const roles: Record<Role, RoleCopy> = {
  student: { label: "學生", title: "學生登入", description: "查詢餐車、預訂餐點與留下評論。", icon: "學" },
  vendor: { label: "餐車", title: "餐車登入", description: "管理進駐申請、菜單、訂單與取餐。", icon: "車" },
  admin: { label: "校方", title: "校方登入", description: "審核進駐申請並管理校園場次。", icon: "校" },
};

const locations = ["明德樓", "蘊德樓", "工院", "管院"];
const roleOrder = Object.keys(roles) as Role[];

const demoAccounts: Record<Role, string[]> = {
  student: ["student_001", "student_002"],
  vendor: ["vendor_user_001", "vendor_user_002"],
  admin: ["admin_001"],
};

export function RoleLogin({ initialRole = "vendor", demoPassword, returnTo }: { initialRole?: Role; demoPassword?: string; returnTo?: string }) {
  const [role, setRole] = useState<Role>(initialRole);
  const [register, setRegister] = useState(false);
  const [account, setAccount] = useState(demoAccounts[initialRole][0] ?? "");
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [truckName, setTruckName] = useState("");
  const [contactName, setContactName] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [studentDestination, setStudentDestination] = useState<string>();

  const copy = roles[role];

  function chooseRole(nextRole: Role) {
    setRole(nextRole);
    setRegister(false);
    setError("");
    setNotice("");
    setAccount(demoAccounts[nextRole][0] ?? "");
    setPassword("");
  }

  function navigateRoles(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: Role;
    switch (event.key) {
      case "ArrowLeft": next = roleOrder[(index + roleOrder.length - 1) % roleOrder.length]!; break;
      case "ArrowRight": next = roleOrder[(index + 1) % roleOrder.length]!; break;
      case "Home": next = roleOrder[0]!; break;
      case "End": next = roleOrder[roleOrder.length - 1]!; break;
      default: return;
    }
    event.preventDefault();
    if (next !== role) chooseRole(next);
    document.getElementById("role-tab-" + next)?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setNotice("");
    const address = email.trim().toLowerCase();
    if (register) {
      if (!truckName.trim() || !contactName.trim() || !address || !password) {
        setError("請填寫餐車名稱、聯絡人、Email 與密碼。");
        return;
      }
      if (password !== confirmPassword) {
        setError("兩次輸入的密碼不一致。");
        return;
      }
      setRegister(false);
      setNotice("註冊流程僅供展示，不會建立帳號；請用範例餐車帳號登入。");
      setPassword("");
      setConfirmPassword("");
      return;
    }
    setBusy(true);
    try {
      const user = await loginWithPassword(account.trim(), password);
      if (user.role === "student") {
        setStudentDestination(returnTo ?? roleHomes.student);
        return;
      }
      window.location.replace(roleHomes[user.role]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "登入失敗，請再試一次。");
      setBusy(false);
    }
  }

  if (studentDestination) return <StudentEntryIntro destination={studentDestination} />;

  return (
    <main className="role-login-page">
      <section className="role-login-art" aria-label="校園餐車平台介紹">
        <div className="role-login-brand"><span className="role-login-mark">CGU</span><span><strong>餐車有約</strong><small>CampusFood</small></span></div>
        <div className="role-login-art-copy"><p className="eyebrow">校園餐車媒合平台</p><h1>讓每一餐，<br />都更靠近校園。</h1><p>學生找得到餐車，廠商管理得了每一場進駐，校方看得見校園餐飲需求。</p></div>
        <div className="role-login-truck" aria-hidden="true"><span>🍱</span><small>校園餐車</small></div>
      </section>
      <section className="role-login-panel" aria-labelledby="login-title">
        <div className="role-login-panel-head"><p className="eyebrow">歡迎回來</p><h2 id="login-title">登入 CampusFood</h2><p>請選擇你的使用角色</p></div>
        <div className="role-switcher" role="tablist" aria-label="登入角色">
          {roleOrder.map((item, index) => <button key={item} id={"role-tab-" + item} type="button" role="tab"
            aria-selected={role === item} aria-controls="role-login-content" tabIndex={role === item ? 0 : -1}
            className={role === item ? "is-selected" : ""} onClick={() => chooseRole(item)}
            onKeyDown={event => navigateRoles(event, index)}>
            <span aria-hidden="true">{roles[item].icon}</span>{roles[item].label}
          </button>)}
        </div>
        <div id="role-login-content" role="tabpanel" aria-labelledby={"role-tab-" + role}>
          <div className="role-login-context"><span className="role-context-icon">{copy.icon}</span><div><strong>{copy.title}</strong><p>{copy.description}</p></div></div>
          {role === "admin" ? (
            <AdminLoginForm demoPassword={demoPassword} />
          ) : register && role === "vendor" ? (
            <form className="role-login-form" onSubmit={submit}><div className="role-form-grid"><label>餐車名稱<input value={truckName} onChange={(event) => setTruckName(event.target.value)} placeholder="例如：長庚好食餐車" required /></label><label>聯絡人<input value={contactName} onChange={(event) => setContactName(event.target.value)} placeholder="姓名" required /></label></div><label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label><label>密碼<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label><label>確認密碼<input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required /></label><p className="role-form-hint">註冊後可再補充營業資訊與菜單。正式資格審核會由校方處理。</p>{error && <p className="role-login-error" role="alert">{error}</p>}<button className="role-primary-button" type="submit">建立餐車帳號</button><button className="role-text-button" type="button" onClick={() => { setRegister(false); setError(""); }}>已有帳號，回到登入</button></form>
          ) : (
            <form className="role-login-form" onSubmit={submit}><label>帳號<input autoComplete="username" value={account} onChange={(event) => setAccount(event.target.value)} required /></label><label>密碼<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>{demoPassword && <button className="role-text-button" type="button" disabled={busy} onClick={() => { setPassword(demoPassword); setError(""); }}>帶入測試密碼</button>}{error && <p className="role-login-error" role="alert">{error}</p>}{notice && <p className="role-login-notice" role="status">{notice}</p>}<button className="role-primary-button" type="submit" disabled={busy}>{busy ? "登入中…" : "登入"}</button>{role === "vendor" && <button className="role-text-button" type="button" onClick={() => { setRegister(true); setError(""); setNotice(""); }}>第一次使用？註冊餐車帳號</button>}</form>
          )}
          <div className="role-login-demo"><strong>範例帳號</strong><span>{role === "admin" ? "admin@cgu.example（或 admin_001）" : demoAccounts[role].join("、")}</span><small>密碼為環境設定的範例帳號密碼</small></div>
        </div>
        <div className="role-login-locations"><span>可申請進駐場地</span><div>{locations.map((location) => <b key={location}>{location}</b>)}</div></div>
      </section>
    </main>
  );
}
