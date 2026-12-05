"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

export default function AdminSession() {
  const [name, setName] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/auth/session", { credentials: "same-origin", cache: "no-store", signal: controller.signal })
      .then(async response => response.ok ? (await response.json()).data : null)
      .then(user => {
        if (!controller.signal.aborted && user) {
          setSignedIn(true);
          setName(user.role === "admin" ? user.name : "此帳號無校方權限");
        }
      }).catch(() => {});
    return () => controller.abort();
  }, []);
  async function logout() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: "{}" });
      if (!response.ok && response.status !== 401) throw new Error("登出失敗，請重試。");
      window.location.assign("/login");
    } catch {
      setBusy(false);
      setError("登出失敗，請重試。");
    }
  }
  return signedIn ? <><small>{name}</small><button className="text-link" onClick={logout} disabled={busy}>登出</button>{error && <small role="alert">{error}</small>}</> : <small><Link href="/admin/login">校方登入</Link></small>;
}
