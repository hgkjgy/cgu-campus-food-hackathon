"use client";

import { DishBoard } from "./WishBoard";
import Image from "next/image";
import Link from "next/link";
import { useRef, useEffect, useState, type FormEvent } from "react";
import { StudentShell } from "./StudentShell";
import { studentLoginHref, useStudentAction, useStudentDemo } from "./StudentDemo";
import { z } from "zod";
import { currentRound, findDuplicate, findWinners, previousRound, rankCandidates, validateNomination, wishCategories } from "./student-demo";

export function WishPool({ mode }: { mode: "categories" | "trucks" }) {
  const [past, setPast] = useState(false);
  return (
    <StudentShell activePage="wishes" campusPreview>
      <div className="wish-pool" data-mode={mode}>
        <header className={mode === "categories" ? "wish-poster wish-poster-compact" : "wish-poster truck-poster"}>
          <div className="wish-poster-copy">
            <h1>校園許願池</h1>
            {mode === "categories" ? <p>選出你想在校園吃到的餐點。</p> : (
              <h2 className="wish-banner-question">
                {past ? previousRound.label + "結果" : <><span>12 月，你想邀哪台</span><span>餐車來長庚？</span></>}
              </h2>
            )}
          </div>
          {mode === "trucks" && <span className="poster-postmark" aria-hidden="true" />}
        </header>
        <nav className="wish-switch" aria-label="許願項目">
          <Link aria-current={mode === "categories" ? "page" : undefined} href="/student/wishes">餐點種類許願</Link>
          <Link aria-current={mode === "trucks" ? "page" : undefined} href="/student/wishes/trucks">餐車提名與投票</Link>
        </nav>
        {mode === "categories" ? <CategoryWishes /> : <TruckWishes past={past} onSwitch={() => setPast(!past)} />}
      </div>
    </StudentShell>
  );
}

const wishRowSchema = z.object({ id: z.string(), name: z.string(), vote_count: z.int().nonnegative(), has_wished: z.boolean() });
const wishListSchema = z.object({ data: z.array(wishRowSchema) });
const wishChangeSchema = z.object({ data: z.object({ category_id: z.string(), has_wished: z.boolean(), vote_count: z.int().nonnegative() }) });
type WishRow = z.infer<typeof wishRowSchema>;
const wishesHref = "/student/wishes";

// 種類、票數與自己的許願狀態都來自後端；student-demo 只提供插圖與舉例文字。
function CategoryWishes() {
  const [rows, setRows] = useState<WishRow[] | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState("");
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/wish-categories", { signal: controller.signal, cache: "no-store" });
        if (response.status === 401) { setSignedOut(true); return; }
        if (!response.ok) throw new Error("load failed");
        setRows(wishListSchema.parse(await response.json()).data);
        setSignedOut(false);
        setLoadError("");
      } catch {
        if (!controller.signal.aborted) setLoadError("無法讀取種類票數，請稍後再試。");
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  async function toggle(row: WishRow) {
    if (pending) return;
    setPending(row.id);
    setNotice(null);
    try {
      const response = await fetch(row.has_wished ? "/api/wishes/" + encodeURIComponent(row.id) : "/api/wishes", {
        method: row.has_wished ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: row.has_wished ? undefined : JSON.stringify({ category_id: row.id }),
      });
      if (response.status === 401) { setSignedOut(true); return; }
      if (response.status === 409 || response.status === 404) {
        // 畫面與後端的狀態不同步（例如另一個分頁已經投過或取消），重新讀取實際票數。
        setNotice({ ok: false, text: "許願狀態已經變更，已重新讀取票數。" });
        setAttempt(value => value + 1);
        return;
      }
      if (!response.ok) throw new Error("change failed");
      const { data } = wishChangeSchema.parse(await response.json());
      setRows(current => current && current.map(item => item.id === data.category_id
        ? { ...item, has_wished: data.has_wished, vote_count: data.vote_count } : item));
      setNotice({ ok: true, text: data.has_wished
        ? `已為「${row.name}」許願，目前 ${data.vote_count} 票。` : `已取消「${row.name}」的許願，目前 ${data.vote_count} 票。` });
    } catch {
      setNotice({ ok: false, text: row.has_wished ? "取消失敗，請稍後再試。" : "許願失敗，請稍後再試。" });
    } finally {
      setPending("");
    }
  }

  if (signedOut) return (
    <div className="wish-category-area">
      <section className="food-ballot" aria-labelledby="wish-ballot-heading">
        <header className="wish-panel-header">
          <h2 id="wish-ballot-heading">餐點類別投票</h2>
          <p role="status">登入學生帳號後，才能查看票數並許願。</p>
        </header>
        <Link className="btn btn-primary" href={studentLoginHref(wishesHref)}>學生登入</Link>
      </section>
    </div>
  );
  if (!rows) return (
    <div className="wish-category-area">
      <section className="food-ballot" aria-labelledby="wish-ballot-heading">
        <header className="wish-panel-header">
          <h2 id="wish-ballot-heading">餐點類別投票</h2>
          {loadError ? <p role="alert" className="student-form-error">{loadError}</p> : <p role="status">正在讀取種類票數…</p>}
        </header>
        {loadError && <button type="button" className="btn btn-primary" onClick={() => { setLoadError(""); setAttempt(attempt + 1); }}>重新讀取</button>}
      </section>
    </div>
  );

  const choices = [...rows].sort((a, b) => a.id.localeCompare(b.id)).map(row => {
    const art = wishCategories.find(item => item.id === row.id);
    return { ...row, count: row.vote_count, examples: art?.examples ?? "", illustration: art?.illustration ?? "bento" };
  });
  return (
    <div className="wish-category-area">
      <DishBoard categories={choices} renderBallot={openProposal => (
        <section className="food-ballot" aria-labelledby="wish-ballot-heading">
          <header className="wish-panel-header">
            <h2 id="wish-ballot-heading">餐點類別投票</h2>
            <p>想讓哪類餐點常來校園？每類可投一票。 <span role="status">已投 {choices.filter(item => item.has_wished).length} / {choices.length} 類</span></p>
            {loadError && <p role="alert" className="student-form-error">{loadError}</p>}
            {notice && <p role={notice.ok ? "status" : "alert"} className={notice.ok ? undefined : "student-form-error"}>{notice.text}</p>}
          </header>
          {choices.length === 0 && <p role="status">目前沒有可以許願的餐點種類。</p>}
          <ul className="food-choices">
            {choices.map(item => (
              <li id={item.id} className="food-choice" data-voted={item.has_wished} key={item.id}>
                <span className={`food-choice-icon food-icon-${item.illustration}`} aria-hidden="true" />
                <div><h3>{item.name}</h3><p>{item.examples}</p></div>
                <div className="food-choice-actions">
                  <span className="food-vote-count">{item.count} 票</span>
                  <button type="button" className="food-choice-toggle" disabled={Boolean(pending)}
                    aria-label={item.name + (item.has_wished ? "取消許願" : "許願")} aria-pressed={item.has_wished}
                    onClick={() => void toggle(item)}>
                    <span aria-hidden="true">{item.has_wished ? "✓" : "＋"}</span> {pending === item.id ? "送出中…" : item.has_wished ? "已許願" : "許願"}
                  </button>
                  <button className="dish-propose" type="button" aria-controls="dish-ideas"
                    onClick={() => openProposal(item.id)}>提議{item.name}餐點</button>
                </div>
              </li>
            ))}
          </ul>

        </section>
      )} />
    </div>
  );
}

const nominationHref = "/student/wishes/trucks";

function TruckWishes({past, onSwitch}: {past: boolean; onSwitch: () => void}) {
  const { truckVote, changeTruck, candidates } = useStudentDemo();
  const requireStudent = useStudentAction();
  const drawer = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (window.location.hash === "#nominate") drawer.current?.showModal();
  }, []);
  const myChoice = candidates.find(item => item.id === truckVote);
  const ranked = rankCandidates(candidates, truckVote);
  const winners = findWinners(previousRound.candidates);

  return (
    <>
      <div className="wish-heading">
        {!past && <div>
          <h3 id="candidate-heading">本期候選餐車</h3>
          {myChoice && <p role="status">我的一票：{myChoice.name}</p>}
        </div>}
        <div className="ticket-tools"><button type="button" onClick={onSwitch}>{past ? "返回本期" : "上期結果"}</button>
          {!past && <details className="ticket-rules"><summary>投票說明</summary><ul><li>截止時間為 {currentRound.deadline}（臺北時間）。</li><li>學生登入後每期可支持一台，截止前可改投或取消。</li><li>第一名及並列第一的餐車由校方優先接洽；全數零票則不選出餐車。</li><li>實際進駐日期以核准後的行事曆為準。</li></ul></details>}
          {!past && <button className="btn btn-primary" onClick={() => drawer.current?.showModal()}>＋ 提名餐車</button>}</div>
      </div>
      {past ? (
        <section className="round-result" aria-label="上期票選結果">
          <h3>{winners.length ? "第一名・待校方接洽" : "本期未選出餐車"}</h3>
          {winners.map(winner => <p key={winner.id}><strong>{winner.name}</strong> · {winner.specialty} · {winner.votes} 票</p>)}
          {winners.length > 0 && <p>校方可參考得票、推薦理由與店家聯絡方式，詢問進駐意願。</p>}
        </section>
      ) : (
        <>
          <section className="candidate-grid" aria-labelledby="candidate-heading">
            {ranked.map(candidate => {
              const voted = truckVote === candidate.id;
              return (
                <article id={candidate.id} className="candidate-card ticket" data-voted={voted} key={candidate.id}>
                  <div className="ticket-medallion">
                    {candidate.photo ? (
                      <Image className="candidate-photo" src={candidate.photo} width={192} height={192} alt={candidate.specialty + "示意圖"} />
                    ) : <span className="ticket-fallback" aria-hidden="true" />}
                  </div>
                  <div className="candidate-body">
                    <h3>{candidate.name}</h3>
                    <span className="ticket-specialty">招牌｜{candidate.specialty}</span>
                    {voted && <span className="vote-stamp">我的一票</span>}
                    <p>{candidate.reason}</p>
                    {(candidate.website || candidate.publicPhone) && <p className="candidate-contact">
                      {candidate.website && <a href={candidate.website} target="_blank" rel="noreferrer">官方社群 ↗</a>}
                      {candidate.publicPhone && <span>公開營業電話 {candidate.publicPhone}</span>}
                    </p>}
                  </div>
                  <div className="candidate-actions">
                    <span aria-live="polite"><strong>{candidate.votes}</strong> 票</span>
                    <button type="button" aria-pressed={voted} aria-label={candidate.name + (voted ? "取消支持" : truckVote ? "改投這台" : "投給這台")}
                      className={voted ? "btn btn-wished" : "btn btn-primary"}
                      onClick={() => requireStudent(`${nominationHref}#${candidate.id}`, () => changeTruck(candidate.id))}>
                      {voted ? "取消支持" : truckVote ? "改投這台" : "投給這台"}
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
          <dialog ref={drawer} className="nomination-drawer" aria-labelledby="nomination-title">
            <button className="drawer-close" onClick={() => drawer.current?.close()} aria-label="關閉提名表單">×</button>
            <NominationForm close={() => drawer.current?.close()} />
          </dialog>
        </>
      )}
    </>
  );
}

function NominationForm({ close }: { close: () => void }) {
  const { candidates, nomination, setNomination, addNomination } = useStudentDemo();
  const requireStudent = useStudentAction();
  const [error, setError] = useState("");
  const [candidateId, setCandidateId] = useState("");

  const query = nomination.name.trim().normalize("NFKC").toLowerCase();
  const matches = query ? candidates.filter(c => c.name.normalize("NFKC").toLowerCase().includes(query)) : [];
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const draft = {
      name: nomination.name.trim(), specialty: nomination.specialty.trim(), reason: nomination.reason.trim(),
      website: nomination.website.trim(), publicPhone: nomination.publicPhone.trim(),
      contactName: nomination.contactName.trim(), contactPhone: nomination.contactPhone.trim(),
    };
    const issue = validateNomination(draft);
    setCandidateId("");
    if (issue) { setError(issue); return; }
    const duplicate = findDuplicate(candidates, draft);
    if (duplicate) {
      setError("這台餐車已有人提名，可以支持原提名。");
      setCandidateId(duplicate.id);
      return;
    }
    setError("");
    requireStudent(nominationHref + "#nominate", () => setCandidateId(addNomination(draft)));
  }

  return (
    <form id="nominate" className="nomination-form" onSubmit={submit}>
      <h3 id="nomination-title">你想推薦哪台車？</h3>
      <p>輸入車名查找本期候選，請用示範資料試填。</p>
      <div className="nomination-fields">
        <label className="nomination-wide">餐車名稱<input required maxLength={60} value={nomination.name} onChange={event => setNomination({ ...nomination, name: event.target.value })} /></label>
        {matches.length > 0 && <div className="nomination-wide similar">已有相似提名：{matches.map(c => <a key={c.id} href={"#"+c.id} onClick={close}>{c.name} ↗ </a>)}</div>}
        {query && <><p className="nomination-wide">填寫招牌菜與推薦理由，官方社群或公開營業電話擇一提供。</p>
        <label>招牌菜或餐點類別<input required maxLength={50} value={nomination.specialty} onChange={event => setNomination({ ...nomination, specialty: event.target.value })} /></label>
        <label className="nomination-wide">推薦理由<textarea required rows={3} maxLength={200} value={nomination.reason} onChange={event => setNomination({ ...nomination, reason: event.target.value })} /></label>
        <label>官方社群網址<input type="url" maxLength={240} value={nomination.website} onChange={event => setNomination({ ...nomination, website: event.target.value })} /></label>
        <label>公開營業電話<input type="tel" maxLength={25} value={nomination.publicPhone} onChange={event => setNomination({ ...nomination, publicPhone: event.target.value })} /></label>
        </>}
      </div>
      {query && <fieldset>
        <legend>校方接洽資料（選填）</legend>
        <p>此處僅示意校方接洽欄位。學生看不到這組資料，展示送出後會清除。</p>
        <div className="nomination-fields">
          <label>聯絡人姓名<input maxLength={40} value={nomination.contactName} onChange={event => setNomination({ ...nomination, contactName: event.target.value })} /></label>
          <label>聯絡電話<input type="tel" maxLength={25} value={nomination.contactPhone} onChange={event => setNomination({ ...nomination, contactPhone: event.target.value })} /></label>
        </div>
      </fieldset>}
      {error && <p role="alert" className="student-form-error">{error}</p>}
      {candidateId && <p role="status">{!error && "已新增展示提名。"} <a onClick={close} href={"#" + candidateId}>查看這台餐車 ↑</a></p>}
      {query && <button type="submit" className="btn btn-primary">送出提名</button>}
    </form>
  );
}
