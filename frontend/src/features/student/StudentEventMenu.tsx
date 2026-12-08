"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { MenuItem } from "../../../../contract";
import { StudentCheckout } from "./StudentCheckout";
import { fetchEventMenu, StudentOrdersApiError } from "./student-orders-api";

type MenuState =
  | { status: "loading" }
  | { status: "ready"; items: MenuItem[] }
  | { status: "failed"; error: unknown };

export function StudentEventMenu({ eventId, closed }: { eventId: string; closed: boolean }) {
  const [state, setState] = useState<MenuState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchEventMenu(eventId, controller.signal).then(
      items => {
        if (!controller.signal.aborted) setState({ status: "ready", items });
      },
      error => {
        if (!controller.signal.aborted) setState({ status: "failed", error });
      },
    );
    return () => controller.abort();
  }, [eventId, attempt]);

  if (state.status === "ready") return <StudentCheckout eventId={eventId} menu={state.items} closed={closed} />;

  const status = state.status === "failed" && state.error instanceof StudentOrdersApiError ? state.error.status : null;
  return <section className="calendar-card" aria-label="場次菜單" aria-busy={state.status === "loading"}>
    <h2>選擇餐點</h2>
    {state.status === "loading" ? <p role="status">菜單載入中…</p>
      : status === 401 ? <>
        <p role="alert">請登入學生帳號後查看菜單。</p>
        <Link className="btn btn-primary" href={{
          pathname: "/login",
          query: { role: "student", returnTo: `/student/events/${encodeURIComponent(eventId)}` },
        }}>學生登入</Link>
      </> : status === 403 ? <p role="alert">目前的帳號沒有查看此場次菜單的權限。</p>
        : status === 404 ? <p role="alert">找不到此場次，請返回行事曆重新選擇。</p>
          : <>
            <p role="alert">菜單載入失敗，請重試。</p>
            <button className="btn btn-outline" type="button" onClick={() => {
              setState({ status: "loading" });
              setAttempt(current => current + 1);
            }}>重新載入菜單</button>
          </>}
  </section>;
}
