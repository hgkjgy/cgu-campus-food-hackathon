"use client";

import Image from "next/image";
import { useState, useRef, type FormEvent } from "react";
import { rankDishes, wishCategories } from "./student-demo";
import { useStudentAction, useStudentDemo } from "./StudentDemo";

const dishAnchor = (id: string) => "dish-idea-" + id;

// 右側人氣榜讀提案牆的同一份提案資料，支持、取消或發表後會跟著重排。
export function WishRanking() {
  const { dishIdeas } = useStudentDemo();
  return <section className="wish-notices" id="wish-ranking">
    <header className="wish-panel-header"><h2>校園人氣佈告欄</h2><p>餐點排行 · 支持人數前十名</p></header>
    <ol aria-label="餐點依支持人數排名">{rankDishes(dishIdeas).map((dish,i) =>
      <li key={dish.id}><small>第 {i+1} 名</small>
        {dish.photo ? <Image unoptimized src={dish.photo} alt="" width={30} height={30}/> : <span aria-hidden="true" className={"food-choice-icon food-icon-"+dish.illustration}/>}
        <strong><a href={"#"+dishAnchor(dish.id)}>{dish.name}</a> <small>{wishCategories.find(c => c.illustration === dish.illustration)?.name}</small></strong>
        <b>{dish.support} 人支持</b></li>)}</ol>
  </section>;
}

const normalize = (value: string) => value.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
export function DishWall() {
  const { student, dishIdeas, dishDraft, setDishDraft, suggestDish, supportDish } = useStudentDemo();
  const requireStudent = useStudentAction();
  const [open, setOpen] = useState(Boolean(dishDraft.name));
  const [message, setMessage] = useState("");
  const [reading, setReading] = useState(false);
  const latest = useRef(0);
  const destination = "/student/wishes#dish-ideas";
  const query = normalize(dishDraft.name);
  const matches = query ? dishIdeas.filter(d => normalize(d.name).includes(query) || query.includes(normalize(d.name))) : [];
  function update(key: keyof typeof dishDraft, value: string) {
    setDishDraft(previous => ({ ...previous, [key]: value }));
    setMessage("");
  }
  function readPhoto(file?: File) {
    const token = ++latest.current;
    setReading(false);
    if (!file) return;
    if (!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size > 5*1024*1024) {
      setMessage("請選擇 5 MB 以內的 JPG、PNG 或 WebP 圖片。"); return;
    }
    const reader = new FileReader();
    setReading(true);
    reader.onloadend = () => {
      if (token !== latest.current) return;
      setReading(false);
      if (typeof reader.result === "string") update("photo", reader.result);
      else setMessage("圖片讀取失敗，請重新選擇。");
    };
    reader.readAsDataURL(file);
  }
  function publish(e: FormEvent) {
    e.preventDefault();
    if (!query) { setMessage("請填寫菜名。"); return; }
    if (matches.some(d => normalize(d.name) === query)) { setMessage("已有相同菜名，可以直接支持原提議。"); return; }
    requireStudent(destination, () => { suggestDish(dishDraft.name.trim()); setOpen(false); setMessage("已貼上點菜牆，並計入你的一票。"); });
  }
  function support(name: string) { requireStudent(destination, () => supportDish(name)); }
  return <section id="dish-ideas" className="dish-wall">
    <header><div><h2>新菜提案牆</h2><p>給店家一道具體菜名，附上理想價格或照片。</p></div>
      <button className="btn btn-primary" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "收起表單" : "＋ 提議一道菜"}</button></header>
    {open && <form onSubmit={publish}>
      <label>菜名<input required maxLength={32} value={dishDraft.name} onChange={e => update("name",e.target.value)} placeholder="例如：打拋豬飯"/></label>
      <label>餐點種類<select value={dishDraft.illustration} onChange={e => update("illustration",e.target.value)}>{wishCategories.map(c => <option key={c.id} value={c.illustration}>{c.name}</option>)}</select></label>
      {matches.length > 0 && <div className="similar">相似提議 {matches.map(d => <button key={d.name} type="button" aria-pressed={d.supporters.includes(student)} onClick={() => support(d.name)}>{d.name} · {d.supporters.includes(student) ? "已支持" : "我也想吃"} {d.votes+d.supporters.length}</button>)}</div>}
      <label>希望價格<select value={dishDraft.budget} onChange={e => update("budget",e.target.value)}><option value="">不限</option>{["60 元以下","61–79 元","80–100 元","101–120 元","121 元以上"].map(x => <option key={x}>{x}</option>)}</select></label>
      <label>想吃的時段<select value={dishDraft.meal} onChange={e => update("meal",e.target.value)}><option value="">不限</option>{["午餐","下午茶","晚餐"].map(x => <option key={x}>{x}</option>)}</select></label>
      <label>一句話給店家<input maxLength={120} placeholder="例如：下課想帶著走，希望醬料分裝。" value={dishDraft.note} onChange={e => update("note",e.target.value)}/></label>
      <label>參考照片（選填）<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { readPhoto(e.target.files?.[0]); e.target.value=""; }}/></label>
      {dishDraft.photo && <div><Image unoptimized src={dishDraft.photo} alt="參考照片預覽" width={100} height={76}/><button type="button" onClick={() => {latest.current++; setReading(false); update("photo","");}}>移除照片</button></div>}
      <button className="btn btn-primary" disabled={reading}>{reading ? "讀取照片中…" : "貼上點菜牆"}</button>
    </form>}
    {message && <p role="status">{message}</p>}
    <div className="dish-posts">{dishIdeas.map(d => <article key={d.id} id={dishAnchor(d.id)}>
      {d.photo ? <Image src={d.photo} unoptimized alt={d.name+"參考圖"} width={360} height={180}/> : <span aria-hidden="true" className={"food-choice-icon food-icon-"+d.illustration}/>}
      <div><h3>{d.name}</h3><small>{[d.meal,d.budget].filter(Boolean).join(" · ")}</small>{d.note && <p>{d.note}</p>}
      <button aria-pressed={d.supporters.includes(student)} onClick={() => support(d.name)}>{d.supporters.includes(student) ? "♥ 已支持" : "♡ 我也想吃"} {d.votes+d.supporters.length}</button></div>
    </article>)}</div>
  </section>;
}
