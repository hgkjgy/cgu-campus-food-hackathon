"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { StudentShell } from "./StudentShell";
import { useStudentDemo } from "./StudentDemo";

const demoEmail = "student@cgu.example";
const demoPassword = "campus-demo";
let replayedIntroAfterReload = false;

export function StudentLogin({ destination, replayIntroOnReload }: { destination: string; replayIntroOnReload: boolean }) {
  const { student, orderTestEmails, pendingEmail, setPendingEmail, signIn } = useStudentDemo();
  const router = useRouter();
  const [register, setRegister] = useState(false);
  const [email, setEmail] = useState(demoEmail);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [verifiedNow, setVerifiedNow] = useState(false);
  const [replayingIntro, setReplayingIntro] = useState(false);
  const password = useRef<HTMLInputElement>(null);
  const confirmation = useRef<HTMLInputElement>(null);

  function fillDemoAccount(address: string) {
    setEmail(address);
    setError("");
    if (password.current) password.current.value = demoPassword;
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

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = email.trim().toLowerCase();
    const value = password.current?.value;
    if (!/^[a-z0-9._-]+@cgu\.example$/.test(address)) {
      setError("請使用 @cgu.example 結尾的展示信箱。");
      return;
    }
    if (value !== demoPassword) {
      setError(register ? "請使用畫面提供的展示密碼。" : "展示密碼不符。可先點「帶入學生」填好帳密。");
      return;
    }
    if (register && confirmation.current?.value !== value) {
      setError("兩次輸入的展示密碼不同。");
      return;
    }
    setError("");
    event.currentTarget.reset();
    if (register) setPendingEmail(address);
    else {
      signIn(address);
      router.replace(destination);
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
          <Link className="profile-back" href={destination.startsWith("/student/orders") ? "/student/calendar" : destination}>← 返回瀏覽</Link>
          {student ? (
            <>
              <h1>{verifiedNow ? "模擬驗證成功" : "已登入展示帳號"}</h1>
              <p>{student}</p>
              <Link className="btn btn-primary" href={destination}>返回原頁</Link>
            </>
          ) : pendingEmail ? (
            <>
              <h1>等待信箱驗證</h1>
              <p>展示收件地址為 <strong>{pendingEmail}</strong>。你可以模擬開啟驗證信完成流程。</p>
              <div className="login-actions">
                <button className="btn btn-primary" type="button" onClick={() => { setVerifiedNow(true); signIn(pendingEmail); }}>模擬完成驗證</button>
                <button className="btn btn-secondary" type="button" onClick={() => setNotice("已模擬重寄驗證信。")}>模擬重寄</button>
                <button className="btn btn-outline" type="button" onClick={() => { setEmail(pendingEmail); setPendingEmail(""); setRegister(true); setNotice(""); }}>修改信箱</button>
              </div>
              {notice && <p role="status">{notice}</p>}
            </>
          ) : (
            <>
              <h1>{register ? "註冊學生帳號" : "學生登入"}</h1>
              <p>使用畫面提供的測試帳號體驗流程，請勿輸入真實帳密。</p>
              <p className="demo-credentials">展示信箱 <strong>{demoEmail}</strong><br />展示密碼 <strong>{demoPassword}</strong></p>
              <form className="login-form" onSubmit={submit}>
                {!register && <div className="login-actions" role="group" aria-label="展示帳號">
                  {(orderTestEmails ?? [demoEmail]).map((address, index) => (
                    <button key={address} type="button" className="btn btn-outline" onClick={() => fillDemoAccount(address)}>
                      帶入學生 {index + 1}
                    </button>
                  ))}
                </div>}
                <label>校務信箱（展示）<input type="email" autoComplete="off" required value={email} onChange={event => setEmail(event.target.value)} /></label>
                <label>展示密碼<input ref={password} type="password" autoComplete={register ? "new-password" : "off"} required /></label>
                {register && <label>確認展示密碼<input ref={confirmation} type="password" autoComplete="new-password" required /></label>}
                {error && <p role="alert" className="student-form-error">{error}</p>}
                <button className="btn btn-primary" type="submit">{register ? "註冊並模擬寄信" : "登入展示帳號"}</button>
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
