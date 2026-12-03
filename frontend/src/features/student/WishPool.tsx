"use client";

import { DishWall, WishRanking } from "./WishBoard";
import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { StudentShell } from "./StudentShell";
import { useStudentAction, useStudentDemo } from "./StudentDemo";
import { currentRound, findDuplicate, findWinners, previousRound, rankCandidates, validateNomination, wishCategories } from "./student-demo";

export function WishPool({ mode }: { mode: "categories" | "trucks" }) {
  return (
    <StudentShell activePage="wishes" campusPreview>
      <div className="wish-pool">
        <header className={mode === "categories" ? "wish-poster wish-poster-compact" : "wish-poster"}>
          <div>
            <h1>校園許願池</h1>
            <p>{mode === "categories" ? "選出你想在校園吃到的餐點。" : "今天想吃什麼？有喜歡的餐車，也可以推薦到校園。"}</p>
          </div>
        </header>
        <nav className="wish-switch" aria-label="許願項目">
          <Link aria-current={mode === "categories" ? "page" : undefined} href="/student/wishes">餐點種類許願</Link>
          <Link aria-current={mode === "trucks" ? "page" : undefined} href="/student/wishes/trucks">餐車提名與投票</Link>
        </nav>
        {mode === "categories" ? <CategoryWishes /> : <TruckWishes />}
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

function TruckWishes() {
  const { truckVote, changeTruck, candidates } = useStudentDemo();
  const requireStudent = useStudentAction();
  const [past, setPast] = useState(false);
  const ranked = rankCandidates(candidates, truckVote);
  const winners = findWinners(previousRound.candidates);

  return (
    <>
      <div className="wish-heading">
        <div><h2>我想推薦哪台車</h2><p>每期可支持一台。截止前可改票，第一名供校方優先接洽。</p></div>
        {!past && <a className="btn btn-primary" href="#nominate">＋ 提名餐車</a>}
      </div>
      <div className="round-switch" role="group" aria-label="餐車投票期別">
        <button type="button" aria-pressed={!past} onClick={() => setPast(false)}>本期投票</button>
        <button type="button" aria-pressed={past} onClick={() => setPast(true)}>上期結果</button>
      </div>
      <div className="round-line">
        <h3>{past ? previousRound.label : currentRound.label}</h3>
        <span>{past ? "投票已截止" : `截止 ${currentRound.deadline}（臺北時間）`}</span>
      </div>
      {past ? (
        <section className="round-result" aria-label="上期票選結果">
          <h3>{winners.length ? "第一名・待校方接洽" : "本期未選出餐車"}</h3>
          {winners.map(winner => <p key={winner.id}><strong>{winner.name}</strong> · {winner.specialty} · {winner.votes} 票</p>)}
          {winners.length > 0 && <p>校方可參考得票、推薦理由與店家聯絡方式，詢問進駐意願。</p>}
        </section>
      ) : (
        <>
          <section className="candidate-grid" aria-label="本期候選餐車">
            {ranked.map(candidate => {
              const voted = truckVote === candidate.id;
              return (
                <article id={candidate.id} className="candidate-card" key={candidate.id}>
                  {candidate.photo && <Image className="candidate-photo" src={candidate.photo} width={700} height={365} alt={candidate.name + "示意圖"} />}
                  <div className="candidate-body">
                    <span className="time-pill">{candidate.specialty}</span>
                    <h3>{candidate.name}</h3>
                    <p>{candidate.reason}</p>
                    {(candidate.website || candidate.publicPhone) && <p className="candidate-contact">
                      {candidate.website && <a href={candidate.website} target="_blank" rel="noreferrer">官方社群 ↗</a>}
                      {candidate.publicPhone && <span>公開營業電話 {candidate.publicPhone}</span>}
                    </p>}
                    <div className="candidate-actions">
                      <span aria-live="polite"><strong>{candidate.votes}</strong> 票</span>
                      <button type="button" aria-pressed={voted} aria-label={candidate.name + (voted ? "取消支持" : "我也想吃")}
                        className={voted ? "btn btn-wished" : "btn btn-primary"}
                        onClick={() => requireStudent(`${nominationHref}#${candidate.id}`, () => changeTruck(candidate.id))}>
                        {voted ? "✓ 已支持・可取消" : truckVote ? "改投這台" : "我也想吃"}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
          <NominationForm />
        </>
      )}
    </>
  );
}

function NominationForm() {
  const { candidates, nomination, setNomination, addNomination } = useStudentDemo();
  const requireStudent = useStudentAction();
  const [error, setError] = useState("");
  const [candidateId, setCandidateId] = useState("");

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
      <h3>提名餐車</h3>
      <p>請用示範資料試填。公開營業電話與官方社群擇一填寫，方便日後接洽。</p>
      <div className="nomination-fields">
        <label>餐車名稱<input required maxLength={60} value={nomination.name} onChange={event => setNomination({ ...nomination, name: event.target.value })} /></label>
        <label>招牌菜或餐點類別<input required maxLength={50} value={nomination.specialty} onChange={event => setNomination({ ...nomination, specialty: event.target.value })} /></label>
        <label className="nomination-wide">推薦理由<textarea required rows={3} maxLength={200} value={nomination.reason} onChange={event => setNomination({ ...nomination, reason: event.target.value })} /></label>
        <label>官方社群網址<input type="url" maxLength={240} value={nomination.website} onChange={event => setNomination({ ...nomination, website: event.target.value })} /></label>
        <label>公開營業電話<input type="tel" maxLength={25} value={nomination.publicPhone} onChange={event => setNomination({ ...nomination, publicPhone: event.target.value })} /></label>
      </div>
      <fieldset>
        <legend>校方接洽資料（選填）</legend>
        <p>此處僅示意校方接洽欄位。學生看不到這組資料，展示送出後會清除。</p>
        <div className="nomination-fields">
          <label>聯絡人姓名<input maxLength={40} value={nomination.contactName} onChange={event => setNomination({ ...nomination, contactName: event.target.value })} /></label>
          <label>聯絡電話<input type="tel" maxLength={25} value={nomination.contactPhone} onChange={event => setNomination({ ...nomination, contactPhone: event.target.value })} /></label>
        </div>
      </fieldset>
      {error && <p role="alert" className="student-form-error">{error}</p>}
      {candidateId && <p role="status">{!error && "已新增展示提名。"} <a href={"#" + candidateId}>查看這台餐車 ↑</a></p>}
      <button type="submit" className="btn btn-primary">送出提名</button>
    </form>
  );
}
