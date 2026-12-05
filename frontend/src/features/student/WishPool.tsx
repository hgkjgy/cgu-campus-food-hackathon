"use client";

import { DishWall, WishRanking } from "./WishBoard";
import Image from "next/image";
import Link from "next/link";
import { useRef, useEffect, useState, type FormEvent } from "react";
import { StudentShell } from "./StudentShell";
import { useStudentAction, useStudentDemo } from "./StudentDemo";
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

function CategoryWishes() {
  const { categoryVotes, changeCategory } = useStudentDemo();
  const requireStudent = useStudentAction();
  const choices = wishCategories.map(item => {
    const voted = categoryVotes.includes(item.id);
    return { ...item, voted, count: item.count + Number(voted) };
  });
  return (
    <div className="wish-category-area">
      <a className="wish-ranking-jump" href="#wish-ranking">看人氣排行 ↓</a>
      <div className="wish-dashboard">
        <section className="food-ballot" aria-labelledby="wish-ballot-heading">
          <header className="wish-panel-header">
            <h2 id="wish-ballot-heading">餐點類別投票</h2>
            <p>想讓哪類餐點常來校園？每類可投一票。 <span role="status">已投 {categoryVotes.length} / {choices.length} 類</span></p>
          </header>
          <ul className="food-choices">
            {choices.map(item => (
              <li id={item.id} className="food-choice" data-voted={item.voted} key={item.id}>
                <span className={`food-choice-icon food-icon-${item.illustration}`} aria-hidden="true" />
                <div><h3>{item.name}</h3><p>{item.examples}</p></div>
                <button type="button" className="food-choice-toggle"
                  aria-label={item.name + "許願"} aria-pressed={item.voted}
                  onClick={() => requireStudent(`/student/wishes#${item.id}`, () => changeCategory(item.id))}>
                  <span aria-hidden="true">{item.voted ? "✓" : "＋"}</span> {item.voted ? "已許願" : "許願"}
                </button>
              </li>
            ))}
          </ul>

        </section>
        <WishRanking choices={choices} />
      </div>
      <DishWall />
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
  useEffect(() => {
    const opener = window.opener;
    if (!opener || opener.closed) return;

    const origin = window.location.origin;
    const ranked = rankCandidates(candidates, truckVote);
    const publicCandidates = ranked.map(({ id, name, specialty, votes }) => ({
      id,
      name,
      specialty,
      votes,
    }));

    function sendVotes() {
      if (opener.closed) return;
      opener.postMessage({
        type: "cgu:school:truck-votes",
        candidates: publicCandidates,
      }, origin);
    }

    function onMessage(event: MessageEvent) {
      if (event.origin !== origin) return;
      if (event.source !== opener) return;
      if (event.data?.type !== "cgu:school:request-truck-votes") return;
      sendVotes();
    }

    window.addEventListener("message", onMessage);
    sendVotes();

    return () => {
      window.removeEventListener("message", onMessage);
    };
  }, [candidates, truckVote]);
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
