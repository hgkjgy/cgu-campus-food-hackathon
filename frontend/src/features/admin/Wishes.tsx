"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { currentRound, previousRound, wishCategories } from "../student/student-demo";

const categorySchema = z.object({ id: z.string(), name: z.string(), vote_count: z.int().nonnegative() });
const responseSchema = z.object({ data: z.array(categorySchema) });
type Category = z.infer<typeof categorySchema>;
type Row = { id: string; name: string; votes: number; specialty?: string };

const foodArt: Record<string, string> = {
  category_001: "0 0", category_002: "50% 0", category_003: "100% 0",
  category_004: "0 100%", category_005: "50% 100%", category_006: "100% 100%",
  "basil-pasta": "50% 0", "paper-bento": "0 0", "slow-taco": "100% 0", "little-dessert": "50% 100%",
};

function Ranking({ rows, award = false }: { rows: Row[]; award?: boolean }) {
  const sorted = [...rows].sort((a, b) => b.votes - a.votes || a.id.localeCompare(b.id));
  const highest = sorted[0]?.votes ?? 0;
  let rank = 0;
  return <>
    <ol className="ranks ballot-list">{sorted.map((row, index) => {
      if (row.votes !== sorted[index - 1]?.votes) rank = index + 1;
      return <li key={row.id} className="rank-row" data-rank={rank}>
        <span className={foodArt[row.id] ? "truck-mark food-mark" : "truck-mark"} aria-hidden="true" style={{ backgroundPosition: foodArt[row.id] }} />
        <div className="rank-info"><strong>{row.name}</strong>
          {row.specialty && <small>{row.specialty}</small>}
          {award && row.votes === highest && highest > 0 && <span className="status approved">優先接洽</span>}
          <span className="bar"><i style={{ width: (highest ? 100 * row.votes / highest : 0) + "%" }} /></span>
        </div><strong className="rank-value">{row.votes} 票</strong>
      </li>;
    })}</ol>
    {!highest && <p className="empty">{sorted.length ? "尚無得票" : "目前沒有提名資料。"}</p>}
  </>;
}

function FoodRanking({ demo }: { demo: boolean }) {
  const [rows, setRows] = useState<Category[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (demo) return;
    const controller = new AbortController();
    async function load() {
      setRows(null);
      setError("");
      try {
        const res = await fetch("/api/wish-categories", { signal: controller.signal, cache: "no-store" });
        if (!res.ok) throw new Error(res.status === 401 ? "請先登入校方帳號。" : "無法讀取種類票數。");
        const body = responseSchema.parse(await res.json());
        if (!controller.signal.aborted) setRows(body.data);
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error && !(cause instanceof z.ZodError) ? cause.message : "種類票數格式錯誤。");
      }
    }
    void load();
    return () => controller.abort();
  }, [demo, attempt]);
  if (demo) return <Ranking rows={wishCategories.map(c => ({ ...c, votes: c.count }))} />;
  if (error) return <div role="alert">{error} <button className="button" onClick={() => retry(attempt + 1)}>重新讀取</button></div>;
  if (!rows) return <p role="status">正在讀取種類票數…</p>;
  return <Ranking rows={rows.map(c => ({ ...c, votes: c.vote_count }))} />;
}

export default function Wishes({ demo }: { demo: boolean }) {
  const [previous, setPrevious] = useState(false);
  const round = previous ? previousRound : currentRound;
  return <div className="columns" data-wish-boards="">
    <section className="panel" data-round="" aria-labelledby="truck-rank-heading">
      <div className="panel-head"><h2 className="marked" id="truck-rank-heading">餐車提名排行</h2></div>
      {demo ? <div data-truck-body="">
        <nav aria-label="餐車提名期別" data-round-nav="">
          <button className="button small" aria-pressed={!previous} onClick={() => setPrevious(false)}>本期提名</button>
          <button className="button small" aria-pressed={previous} onClick={() => setPrevious(true)}>上期結果</button>
        </nav>
        <p className="meta">{round.label} · 展示快照</p>
        {!previous && <p className="meta">截止時間 {currentRound.deadline}（臺北時間）</p>}
        <Ranking rows={round.candidates} award={previous} />
      </div> : <p className="notice">具名餐車提名票數待串接，正式排行尚未開放。</p>}
    </section>
    <section className="panel" data-food-board="" aria-labelledby="food-rank-heading">
      <div className="panel-head"><h2 className="marked" id="food-rank-heading">食物種類提名排行</h2></div>
      <div data-food-body=""><FoodRanking demo={demo} /></div>
    </section>
  </div>;
}
