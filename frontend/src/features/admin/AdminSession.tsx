"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

export default function AdminSession() {
  const [session, setSession] = useState<{ name: string } | null>();
  const [unavailable, setUnavailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/auth/session", { credentials: "same-origin", cache: "no-store", signal: controller.signal })
      .then(async response => {
        if (response.status === 401 || response.status === 404) return null;
        if (!response.ok) throw new Error();
        return (await response.json()).data;
      })
      .then(user => {
        if (!controller.signal.aborted) {
          setSession(user ? { name: user.role === "admin" ? user.name : "此帳號無校方權限" } : null);
        }
      }).catch(() => { if (!controller.signal.aborted) setUnavailable(true); });
    return () => controller.abort();
  }, []);
  async function logout() {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: "{}",
      });
      if (!response.ok && response.status !== 401) throw new Error();
      window.location.replace("/login");
    } catch {
      setBusy(false); setError("登出失敗，請重試。");
    }
  }
  if (session) return <><small>{session.name}</small><button className="text-link" onClick={logout} disabled={busy}>登出</button>{error && <small role="alert">{error}</small>}</>;
  if (session === undefined && !unavailable) return <small>讀取帳號中…</small>;
  return <small>{unavailable && "帳號暫時無法查詢 · "}<Link href="/login">校方登入</Link></small>;
}
