"use client";

import { useState, type FormEvent } from "react";

async function post(path: string, payload: Record<string, string>) {
  return fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    cache: "no-store",
    body: JSON.stringify(payload),
  });
}

export function AdminLogoutButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function logout() {
    setBusy(true);
    setError("");
    try {
      const response = await post("/api/auth/logout", {});
      if (!response.ok && response.status !== 401) throw new Error();
      window.location.replace("/login");
    } catch {
      setError("登出失敗，請再試一次。");
      setBusy(false);
    }
  }
  return <div><button type="button" className="btn btn-outline" disabled={busy} onClick={logout}>
    {busy ? "登出中…" : "登出"}
  </button>{error && <p role="alert">{error}</p>}</div>;
}

export function AdminLoginForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [otherRole, setOtherRole] = useState(false);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const response = await post("/api/auth/login", {
        user_id: String(fields.get("user_id") ?? "").trim(),
        password: String(fields.get("password") ?? ""),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message || "登入失敗，請再試一次。");
      if (result.data?.role !== "admin") {
        setOtherRole(true);
        throw new Error("此帳號沒有校方權限，請改用校方帳號。");
      }
      window.location.replace("/admin");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "無法連線，請稍後再試。");
      setBusy(false);
    }
  }

  return <>
    <form className="role-login-form" onSubmit={login}>
      <label>帳號<input name="user_id" autoComplete="username" required /></label>
      <label>密碼<input name="password" type="password" autoComplete="current-password" required /></label>
      {error && <p className="role-login-error" role="alert">{error}</p>}
      <button className="role-primary-button" disabled={busy} type="submit">{busy ? "登入中…" : "登入"}</button>
    </form>
    {otherRole && <AdminLogoutButton />}
  </>;
}
