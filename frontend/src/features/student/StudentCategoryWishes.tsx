"use client";

import { useEffect, useRef, useState } from "react";
import { WishRanking } from "./WishBoard";
import { fetchStudentWishCategories, StudentCampusApiError, updateStudentWish, type StudentWishCategory } from "./student-campus-api";
import { wishCategories } from "./student-demo";

type CategoryVote = { id: string; name: string; cancel: boolean };

type WishList = { status: "loading" } | { status: "error"; message: string }
  | { status: "ready"; categories: StudentWishCategory[] };

export function StudentCategoryWishes() {
  const [list, setList] = useState<WishList>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState<CategoryVote | null>(null);
  const [completed, setCompleted] = useState<CategoryVote | null>(null);
  const [voteError, setVoteError] = useState("");
  const requestScope = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    requestScope.current = controller;
    void fetchStudentWishCategories(controller.signal).then(categories => {
      if (!controller.signal.aborted) setList({ status: "ready", categories });
    }, (error: unknown) => {
      if (!controller.signal.aborted) {
        setList({ status: "error", message: error instanceof Error ? error.message : "許願類別載入失敗。" });
      }
    });
    return () => controller.abort();
  }, [attempt]);

  function reload() {
    setCompleted(null);
    setList({ status: "loading" });
    setAttempt(previous => previous + 1);
  }

  async function submit(vote: CategoryVote) {
    const signal = requestScope.current?.signal;
    if (!signal || signal.aborted || pending || list.status !== "ready") return;
    setPending(vote);
    setCompleted(null);
    setVoteError("");

    try {
      const result = await updateStudentWish(vote.id, vote.cancel, signal);
      if (signal.aborted) return;
      setList(previous => previous.status === "ready" ? {
        status: "ready",
        categories: previous.categories.map(category => category.id === result.category_id ? {
          ...category, vote_count: result.vote_count, has_wished: result.has_wished,
        } : category),
      } : previous);
      setCompleted(vote);
    } catch (error) {
      if (signal.aborted) return;
      const message = error instanceof Error ? error.message : "許願操作失敗。";
      if (error instanceof StudentCampusApiError && (error.status === 401 || error.status === 403)) {
        setList({ status: "error", message });
      } else {
        setVoteError(message);
        reload();
      }
    } finally {
      if (!signal.aborted) setPending(null);
    }
  }

  const categories = list.status === "ready" ? list.categories : [];
  const choices = [...categories].sort((a, b) => a.id.localeCompare(b.id)).map(category => {
    const artwork = wishCategories.find(item => item.id === category.id);
    return {
      id: category.id, name: category.name, count: category.vote_count, voted: category.has_wished,
      illustration: artwork?.illustration, examples: artwork?.examples,
    };
  });

  return <div className="wish-category-area">
    {completed && <p role="status">
      {completed.cancel ? `已取消「${completed.name}」的許願。` : `已為「${completed.name}」許願。`}
    </p>}
    {voteError && <p role="alert">{voteError}</p>}
    {choices.length ? <>
      <a className="wish-ranking-jump" href="#wish-ranking">看種類排行 ↓</a>
      <div className="wish-dashboard">
        <section className="food-ballot" aria-labelledby="wish-ballot-heading">
          <header className="wish-panel-header">
            <h2 id="wish-ballot-heading">餐點種類許願</h2>
            <p>每類可投一票，已許願可再按一次取消。 <span role="status">已投 {choices.filter(choice => choice.voted).length} / {choices.length} 類</span></p>
          </header>
          <ul className="food-choices">
            {choices.map(choice => {
              const sending = pending?.id === choice.id;
              return <li id={choice.id} className="food-choice" data-voted={choice.voted} key={choice.id}>
                {choice.illustration && <span className={`food-choice-icon food-icon-${choice.illustration}`} aria-hidden="true" />}
                <h3>{choice.name}</h3>
                {choice.examples && <p>{choice.examples}</p>}
                <p><strong>{choice.count}</strong> 票</p>
                <button type="button" className="food-choice-toggle" disabled={pending !== null}
                  aria-label={`${choice.voted ? "取消" : ""}${choice.name}許願`}
                  aria-pressed={choice.voted}
                  onClick={() => void submit({ id: choice.id, name: choice.name, cancel: choice.voted })}>
                  {sending ? choice.voted ? "取消中…" : "送出中…" : choice.voted ? "已許願" : "許願"}
                </button>
              </li>;
            })}
          </ul>
        </section>
        <WishRanking choices={choices} />
      </div>
    </> : <section className="food-ranking" aria-labelledby="wish-ballot-heading">
      <h2 id="wish-ballot-heading">餐點種類許願</h2>
      {list.status === "loading" && <p role="status">正在載入許願類別…</p>}
      {list.status === "ready" && <p>目前沒有可許願的類別。</p>}
      {list.status === "error" && <>
        <p role="alert">{list.message}</p>
        <button className="btn btn-outline" type="button" onClick={() => { setVoteError(""); reload(); }}>重新載入</button>
      </>}
    </section>}
  </div>;
}
