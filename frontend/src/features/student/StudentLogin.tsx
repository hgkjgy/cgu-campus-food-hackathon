"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { StudentShell } from "./StudentShell";
import { loginWithPassword, logoutSession } from "../../services/session";
import { useStudentDemo } from "./StudentDemo";

const demoAccounts = ["student_001", "student_002"];
let replayedIntroAfterReload = false;

export function StudentLogin({ destination, replayIntroOnReload }: { destination: string; replayIntroOnReload: boolean }) {
  const { student, pendingEmail, setPendingEmail, signIn } = useStudentDemo();
  const router = useRouter();
  const [register, setRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [account, setAccount] = useState(demoAccounts[0] ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [replayingIntro, setReplayingIntro] = useState(false);
  const password = useRef<HTMLInputElement>(null);
  const confirmation = useRef<HTMLInputElement>(null);

  function fillDemoAccount(id: string) {
    setAccount(id);
    setError("");
    password.current?.focus();
  }

  useLayoutEffect(() => {
    if (!replayIntroOnReload || replayedIntroAfterReload || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const [navigation] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    if (navigation?.type !== "reload") return;
    const initialUrl = new URL(navigation.name);
    if (initialUrl.pathname !== "/student/login" || initialUrl.searchParams.has("returnTo")) return;

    // The navigation entry still reports a reload when the intro returns to login in this document.
    replayedIntroAfterReload = true;
    setReplayingIntro(true);
    router.replace("/student/intro");
  }, [replayIntroOnReload, router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const value = password.current?.value ?? "";
    setNotice("");
    if (register) {
      const address = email.trim().toLowerCase();
      if (!/^[a-z0-9._-]+@cgu\.example$/.test(address)) {
        setError("請使用 @cgu.example 結尾的展示信箱。");
        return;
      }
      if (confirmation.current?.value !== value) {
        setError("兩次輸入的密碼不同。");
        return;
      }
      setError("");
      event.currentTarget.reset();
      setPendingEmail(address);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const user = await loginWithPassword(account.trim(), value);
      if (user.role !== "student") {
        await logoutSession().catch(() => undefined);
        throw new Error("這不是學生帳號，請改從角色登入頁登入。");
      }
      signIn(user.id);
      router.replace(destination);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "登入失敗，請再試一次。");
      setBusy(false);
    }
  }

  if (replayingIntro) return null;

  return (
    <StudentShell activePage="account" campusPreview>
      <section className="student-login">
        <div className="login-art">
          <div><h2>長庚校園餐車</h2><p>登入後即可預訂餐點、為餐車投票。</p></div>
        </div>
        <div className="login-content">
          <Link className="profile-back" href="/login">← 返回角色選擇</Link>
          {student ? (
            <>
              <h1>已登入學生帳號</h1>
              <p>{student}</p>
              <Link className="btn btn-primary" href={destination}>返回原頁</Link>
            </>
          ) : pendingEmail ? (
            <>
              <h1>等待信箱驗證</h1>
              <p>展示收件地址為 <strong>{pendingEmail}</strong>。你可以模擬開啟驗證信完成流程。</p>
              <div className="login-actions">
                <button className="btn btn-primary" type="button" onClick={() => { setPendingEmail(""); setRegister(false); setNotice("展示環境不會建立新帳號，請改用範例學生帳號登入。"); }}>模擬完成驗證</button>
                <button className="btn btn-secondary" type="button" onClick={() => setNotice("已模擬重寄驗證信。")}>模擬重寄</button>
                <button className="btn btn-outline" type="button" onClick={() => { setEmail(pendingEmail); setPendingEmail(""); setRegister(true); setNotice(""); }}>修改信箱</button>
              </div>
              {notice && <p role="status">{notice}</p>}
            </>
          ) : (
            <>
              <h1>{register ? "註冊學生帳號" : "學生登入"}</h1>
              <p>{register ? "註冊流程僅供展示，不會建立帳號。" : "請用範例學生帳號登入，請勿輸入真實帳密。"}</p>
              {!register && <p className="demo-credentials">範例帳號 <strong>{demoAccounts.join("、")}</strong><br />密碼為環境設定的範例帳號密碼</p>}
              {notice && <p role="status">{notice}</p>}
              <form className="login-form" onSubmit={submit}>
                {!register && <div className="login-actions" role="group" aria-label="展示帳號">
                  {demoAccounts.map((address, index) => (
                    <button key={address} type="button" className="btn btn-outline" onClick={() => fillDemoAccount(address)}>
                      帶入學生 {index + 1}
                    </button>
                  ))}
                </div>}
                {register ? <label>校務信箱（展示）<input type="email" autoComplete="off" required value={email} onChange={event => setEmail(event.target.value)} /></label>
                  : <label>帳號<input autoComplete="username" required value={account} onChange={event => setAccount(event.target.value)} /></label>}
                <label>密碼<input ref={password} type="password" autoComplete={register ? "new-password" : "current-password"} required /></label>
                {register && <label>確認密碼<input ref={confirmation} type="password" autoComplete="new-password" required /></label>}
                {error && <p role="alert" className="student-form-error">{error}</p>}
                <button className="btn btn-primary" type="submit" disabled={busy}>{register ? "註冊並模擬寄信" : busy ? "登入中…" : "登入"}</button>
              </form>
              <button type="button" className="login-toggle" onClick={() => { setRegister(!register); setError(""); if (password.current) password.current.value = ""; }}>
                {register ? "已有帳號，回到登入" : "第一次使用？註冊學生帳號"}
              </button>
            </>
          )}
        </div>
      </section>
    </StudentShell>
  );
}
