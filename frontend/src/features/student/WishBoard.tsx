"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { z } from "zod";
import {
  dishBudgets, dishMeals, dishPhotoLimit, dishPhotoTypes, dishProposalSchema, normalizeDishName,
  type DishProposal,
} from "../../../../contract/dish-proposals";
import { rankDishes, wishCategories } from "./student-demo";

type Category = { id: string; name: string };

const dishList = z.object({ data: z.array(dishProposalSchema) });
const resultId = z.object({ data: z.object({ id: z.string() }) });
const cardId = (id: string) => `dish-${id}`;
const illustrationOf = (id: string) => wishCategories.find(category => category.id === id)?.illustration ?? "bento";

async function dishRequest(path: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(path, { cache: "no-store", ...init });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error?.message ?? "餐點提案暫時無法處理，請稍後重試。");
  return result;
}

async function fetchDishes(signal?: AbortSignal) {
  return dishList.parse(await dishRequest("/api/dish-proposals", { signal })).data;
}

function DishIllustration({ dish }: { dish: DishProposal }) {
  return dish.photo_url
    ? <Image unoptimized src={dish.photo_url} alt={dish.name + "參考圖"} width={360} height={180} />
    : <span aria-hidden="true" className={`food-choice-icon food-icon-${illustrationOf(dish.category_id)}`} />;
}

function WishRanking({ dishes, categories }: { dishes: DishProposal[]; categories: Category[] }) {
  // API 已依新到舊排序，同票時沿用這個順序。
  const ranking = rankDishes(dishes);
  return (
    <section className="wish-notices" id="wish-ranking">
      <header className="wish-panel-header"><h2>校園人氣佈告欄</h2><p>餐點排行 · 支持人數前十名</p></header>
      {ranking.length ? <ol aria-label="餐點提案支持數排行">
        {ranking.map((dish, index) => (
          <li key={dish.id}>
            <small>第 {index + 1} 名</small>
            <DishIllustration dish={dish} />
            <div>
              <a href={`#${cardId(dish.id)}`}>{dish.name}</a>
              <small>{categories.find(category => category.id === dish.category_id)?.name}</small>
            </div>
            <b>{dish.support_count} 人支持</b>
          </li>
        ))}
      </ol> : <p>目前還沒有餐點提案。</p>}
    </section>
  );
}

export function DishBoard({ categories, renderBallot }: {
  categories: Category[];
  renderBallot: (openProposal: (categoryId: string) => void) => ReactNode;
}) {
  const [dishes, setDishes] = useState<DishProposal[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [categoryId, setCategoryId] = useState("");
  const [formRequest, setFormRequest] = useState(0);
  const [dishName, setDishName] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();
  const dishInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const posts = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetchDishes(controller.signal).then(setDishes, () => {
      if (!controller.signal.aborted) setLoadError(true);
    });
    return () => controller.abort();
  }, [retry]);

  useEffect(() => {
    if (formRequest) dishInput.current?.focus();
  }, [formRequest]);

  function openProposal(id: string) {
    setCategoryId(id);
    setFormRequest(value => value + 1);
    setNotice(undefined);
  }

  function closeForm() {
    setFormRequest(0);
    setDishName("");
    setPhoto(null);
  }

  async function refreshDishes() {
    try {
      setDishes(await fetchDishes());
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }

  function choosePhoto(file: File | null) {
    if (file && (!dishPhotoTypes.some(type => type === file.type) || file.size === 0 || file.size > dishPhotoLimit)) {
      if (photoInput.current) photoInput.current.value = "";
      setPhoto(null);
      setNotice({ text: "請選擇 5 MB 以內的 JPG、PNG 或 WebP 圖片。", error: true });
      return;
    }
    setPhoto(file);
    setNotice(undefined);
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const form = new FormData(event.currentTarget);
    form.delete("photo");
    if (photo) form.set("photo", photo);
    setBusy(true);
    setNotice(undefined);
    try {
      resultId.parse(await dishRequest("/api/dish-proposals", { method: "POST", body: form }));
      closeForm();
      await refreshDishes();
      posts.current?.scrollTo({ left: 0 });
      setNotice({ text: "已發表餐點提案，並計入你的一票。" });
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : "提案未送出，請稍後重試。", error: true });
      await refreshDishes();
    } finally {
      setBusy(false);
    }
  }

  async function changeSupport(dish: DishProposal) {
    if (busy) return;
    setBusy(true);
    setNotice(undefined);
    try {
      await dishRequest(`/api/dish-proposals/${dish.id}/support`, { method: dish.has_supported ? "DELETE" : "PUT" });
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : "無法更新支持，請稍後重試。", error: true });
    } finally {
      await refreshDishes();
      setBusy(false);
    }
  }

  function scrollPosts(direction: number) {
    const list = posts.current;
    if (list) list.scrollBy({ left: direction * list.clientWidth * 0.85 });
  }

  const query = normalizeDishName(dishName);
  const similar = query ? (dishes ?? []).filter(dish => {
    const name = normalizeDishName(dish.name);
    return name.includes(query) || query.includes(name);
  }) : [];

  return (
    <>
      <a className="wish-ranking-jump" href="#wish-ranking">看人氣排行 ↓</a>
      <div className="wish-dashboard">
        {renderBallot(openProposal)}
        {dishes ? <WishRanking dishes={dishes} categories={categories} /> : (
          <section className="wish-notices" id="wish-ranking">
            <header className="wish-panel-header"><h2>校園人氣佈告欄</h2></header>
            <p role="status">{loadError ? "暫時無法顯示排行。" : "正在讀取餐點排行…"}</p>
          </section>
        )}
      </div>
      <section className="dish-wall" id="dish-ideas">
        <header>
          <div><h2>餐點提案牆</h2><p>按「我也想吃」支持餐點。新提案會出現在左側。</p></div>
          <div className="dish-scroll-controls">
            <button type="button" aria-label="向左瀏覽餐點" onClick={() => scrollPosts(-1)}>←</button>
            <button type="button" aria-label="向右瀏覽餐點" onClick={() => scrollPosts(1)}>→</button>
          </div>
        </header>
        {formRequest > 0 && <form onSubmit={publish}>
          <fieldset disabled={busy}>
            <label>菜名<input ref={dishInput} name="name" value={dishName} onChange={event => setDishName(event.target.value)}
              required maxLength={32} placeholder="例如：打拋豬飯" /></label>
            <label>餐點種類<select name="category_id" value={categoryId} onChange={event => setCategoryId(event.target.value)}>
              {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select></label>
            {similar.length > 0 && <div className="similar">相似提議 {similar.map(dish => (
              <a key={dish.id} href={`#${cardId(dish.id)}`}>{dish.name} · {dish.support_count} 人支持</a>
            ))}</div>}
            <label>希望價格<select name="budget"><option value="">不限</option>
              {dishBudgets.map(budget => <option key={budget}>{budget}</option>)}</select></label>
            <label>想吃的時段<select name="meal"><option value="">不限</option>
              {dishMeals.map(meal => <option key={meal}>{meal}</option>)}</select></label>
            <label>一句話給店家<input name="note" maxLength={120} placeholder="例如：醬料可以另外裝。" /></label>
            <label>參考照片（選填）<input ref={photoInput} name="photo" type="file" accept={dishPhotoTypes.join(",")}
              onChange={event => choosePhoto(event.target.files?.[0] ?? null)} /></label>
            {photo && <button type="button" onClick={() => {
              if (photoInput.current) photoInput.current.value = "";
              choosePhoto(null);
            }}>移除照片</button>}
            <button className="btn btn-primary" type="submit">{busy ? "送出中…" : "貼上餐點提案牆"}</button>
            <button className="btn btn-secondary" type="button" onClick={closeForm}>收起表單</button>
          </fieldset>
        </form>}
        {notice && <p role={notice.error ? "alert" : "status"}>{notice.text}</p>}
        {loadError && <p role="alert">無法更新餐點提案。 <button type="button" onClick={() => {
          setLoadError(false);
          setRetry(value => value + 1);
        }}>重新載入</button></p>}
        {!dishes && !loadError && <p role="status">正在載入餐點提案…</p>}
        {dishes?.length === 0 && <p>還沒有餐點提案。選擇一個餐點種類就能新增提案。</p>}
        <div className="dish-posts" ref={posts}>
          {dishes?.map(dish => (
            <article id={cardId(dish.id)} key={dish.id} tabIndex={-1}>
              <DishIllustration dish={dish} />
              <div>
                <h3>{dish.name}</h3>
                <small>{[dish.meal, dish.budget].filter(Boolean).join(" · ")}</small>
                {dish.note && <p>{dish.note}</p>}
                <button type="button" aria-pressed={dish.has_supported} disabled={busy} onClick={() => void changeSupport(dish)}>
                  {dish.has_supported ? "♥ 已支持" : "♡ 我也想吃"} {dish.support_count}
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
