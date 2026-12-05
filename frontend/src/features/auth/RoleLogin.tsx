"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type KeyboardEvent } from "react";
import { useStudentDemo } from "../student/StudentDemo";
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

export function RoleLogin({ adminEntryHref = "/admin/applications" }: { adminEntryHref?: string }) {
  const router = useRouter();
  const { signIn: signInStudent, signOut: signOutStudent } = useStudentDemo();
  const [role, setRole] = useState<Role>("vendor");
  const [register, setRegister] = useState(false);
  const [email, setEmail] = useState("vendor@cgu.example");
  const [password, setPassword] = useState("campus-demo");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [truckName, setTruckName] = useState("");
  const [contactName, setContactName] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const copy = roles[role];

  function chooseRole(nextRole: Role) {
    setRole(nextRole);
    setRegister(false);
    setError("");
    setNotice("");
    setEmail(nextRole === "vendor" ? "vendor@cgu.example" : nextRole === "admin" ? "" : "student@cgu.example");
    setPassword(nextRole === "admin" ? "" : "campus-demo");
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

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (role === "admin") return;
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
      setNotice("註冊資料已保存為展示草稿，請用帳號密碼登入。正式帳號建立待身分服務接通。");
      setEmail(address);
      setPassword("");
      setConfirmPassword("");
      return;
    }
    if (password !== "campus-demo") {
      setError("展示環境請使用密碼 campus-demo。");
      return;
    }
    if (role === "vendor") {
      signOutStudent();
      document.cookie = `vendor_session=${address.includes("002") ? "vendor_session_002" : "vendor_session_001"}; Path=/; SameSite=Lax`;
      router.replace("/vendor/dashboard");
      return;
    }
    if (role === "student") {
      signInStudent(address);
      router.replace("/student/calendar");
      return;
    }
  }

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
            <div className="role-login-form">
              <Link className="btn role-primary-button" href={adminEntryHref}>{adminEntryHref === "/admin/login" ? "前往校方登入" : "前往校方審核"}</Link>
              {adminEntryHref === "/admin/applications" && <Link className="role-text-button" href="/admin/applications?demo=1">查看校方展示</Link>}
            </div>
          ) : register && role === "vendor" ? (
            <form className="role-login-form" onSubmit={submit}><div className="role-form-grid"><label>餐車名稱<input value={truckName} onChange={(event) => setTruckName(event.target.value)} placeholder="例如：長庚好食餐車" required /></label><label>聯絡人<input value={contactName} onChange={(event) => setContactName(event.target.value)} placeholder="姓名" required /></label></div><label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label><label>密碼<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label><label>確認密碼<input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required /></label><p className="role-form-hint">註冊後可再補充營業資訊與菜單。正式資格審核會由校方處理。</p>{error && <p className="role-login-error" role="alert">{error}</p>}<button className="role-primary-button" type="submit">建立餐車帳號</button><button className="role-text-button" type="button" onClick={() => { setRegister(false); setError(""); }}>已有帳號，回到登入</button></form>
          ) : (
            <form className="role-login-form" onSubmit={submit}><label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label><label>密碼<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>{error && <p className="role-login-error" role="alert">{error}</p>}{notice && <p className="role-login-notice" role="status">{notice}</p>}<button className="role-primary-button" type="submit">登入</button>{role === "vendor" && <button className="role-text-button" type="button" onClick={() => { setRegister(true); setError(""); setNotice(""); }}>第一次使用？註冊餐車帳號</button>}{role === "student" && <Link className="role-text-button" href="/student/intro">使用學生展示登入頁</Link>}</form>
          )}
          {role !== "admin" && <div className="role-login-demo"><strong>展示帳號</strong><span>{role === "vendor" ? "vendor@cgu.example" : "student@cgu.example"}</span><small>密碼：campus-demo</small></div>}
        </div>
        <div className="role-login-locations"><span>可申請進駐場地</span><div>{locations.map((location) => <b key={location}>{location}</b>)}</div></div>
      </section>
    </main>
  );
}
