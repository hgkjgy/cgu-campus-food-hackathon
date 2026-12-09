"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Slot, StudentOrderCard } from "../../../../contract";
import { StudentShell } from "./StudentShell";
import { studentLoginHref, useStudentDemo } from "./StudentDemo";
import { orderDate, orderTime, orderWeek, pickupStages } from "./student-order-demo";
import { fetchStudentOrders, groupStudentOrders, StudentOrdersApiError, submitOrderReview, type StudentApiOrder } from "./student-orders-api";
import { trucks } from "./truck-profiles";
import "./student-orders.css";

const orderPages = [
  { view: "week", title: "我的訂單", href: "/student/orders" },
  { view: "history", title: "歷史訂單", href: "/student/orders/history" },
] as const;

const filters = [
  { key: "pending", label: "待取餐" },
  { key: "collected", label: "已取餐" },
] as const;

// 資料庫沒有餐車圖片欄位：以餐車名稱對照既有的學生端圖片，對不到的用預設餐盒圖。
const defaultOrderPhoto = "/images/student/signature-bento.webp";
const orderPhotos: ReadonlyMap<string, string> = new Map(trucks.map(truck => [truck.name, truck.signaturePhoto]));
const progressSteps = Object.entries(pickupStages);
const numberFormat = new Intl.NumberFormat("zh-TW");
const amount = (value: number) => `NT$ ${numberFormat.format(value)}`;
const pickupSlotLabels: Record<Slot, string> = { lunch: "午餐", dinner: "晚餐" };
const taipeiDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" });

type OrdersView = (typeof orderPages)[number]["view"];
type OrdersProps = { view: OrdersView; loadCardsAction: () => Promise<StudentOrderCard[]> };
// 訂單本體來自 GET /api/orders，卡片上的餐車、場次、取餐號碼、階段與評論來自 server action。
type CardOrder = { order: StudentApiOrder; card: StudentOrderCard };
type OrderGroups = { weekStart: string; currentOrders: CardOrder[]; pastOrderWeeks: [string, CardOrder[]][] };
type OrdersState =
  | { phase: "loading" }
  | { phase: "success"; groups: OrderGroups }
  | { phase: "error"; message: string; needsLogin: boolean };

export function StudentOrders(props: OrdersProps) {
  const { student } = useStudentDemo();
  return <StudentOrdersView key={student} {...props} />;
}

function StudentOrdersView({ view, loadCardsAction }: OrdersProps) {
  const [state, setState] = useState<OrdersState>({ phase: "loading" });
  const [retryCount, setRetryCount] = useState(0);
  const returnTo = view === "history" ? "/student/orders/history" : "/student/orders";

  useEffect(() => {
    const controller = new AbortController();
    void fetchStudentOrders(controller.signal)
      .then(async orders => {
        if (controller.signal.aborted) return;
        const cards = orders.length ? await loadCardsAction() : [];
        if (controller.signal.aborted) return;
        const cardByOrder = new Map(cards.map(card => [card.order_id, card]));
        const groups = groupStudentOrders(orders, new Date());
        // 卡片資料載入失敗時顯示重試，避免畫面把有效的訂單藏起來。
        const withCards = (list: StudentApiOrder[]) => list.map(order => {
          const card = cardByOrder.get(order.id);
          if (!card) throw new Error("缺少訂單卡片資料。");
          return { order, card };
        });
        setState({
          phase: "success",
          groups: {
            weekStart: groups.weekStart,
            currentOrders: withCards(groups.currentOrders),
            pastOrderWeeks: groups.pastOrderWeeks
              .map(([week, weekOrders]): [string, CardOrder[]] => [week, withCards(weekOrders)])
              .filter(([, weekOrders]) => weekOrders.length > 0),
          },
        });
      })
      .catch(error => {
        if (!controller.signal.aborted) setState({
          phase: "error",
          message: error instanceof StudentOrdersApiError ? error.message : "訂單載入失敗。",
          needsLogin: error instanceof StudentOrdersApiError && error.status === 401,
        });
      });
    return () => controller.abort();
  }, [loadCardsAction, retryCount]);

  function reloadOrders() {
    setState({ phase: "loading" });
    setRetryCount(count => count + 1);
  }

  const weekStart = state.phase === "success" ? state.groups.weekStart : null;
  const history = view === "history";
  return (
    <StudentShell activePage="orders" campusPreview>
      <div className="student-orders" data-view={view}>
        <header className="lunch-poster student-orders-poster">
          <div className="lunch-poster-copy">
            <h1>{history ? "歷史訂單" : "我的訂單"}</h1>
            {history ? <p>依下單週次查看之前的餐點與取餐紀錄。</p> : weekStart && <p>本週 {orderWeek(weekStart)}</p>}
          </div>
        </header>
        <nav className="wish-switch" aria-label="訂單頁面">
          {orderPages.map(page => (
            <Link key={page.view} href={page.href} aria-current={view === page.view ? "page" : undefined}>
              {page.title}
            </Link>
          ))}
        </nav>

        {state.phase === "loading" && <p className="student-orders-sync" role="status">正在載入訂單…</p>}
        {state.phase === "error" && <div className="student-orders-sync">
          <p role="alert">{state.message}</p>
          {state.needsLogin ? <Link className="btn btn-primary" href={studentLoginHref(returnTo)}>學生登入</Link>
          : <button className="btn btn-outline" type="button" onClick={reloadOrders}>重新載入</button>}
        </div>}
        {state.phase === "success" && <>
          <div className="student-orders-sync"><button className="btn btn-outline" type="button" onClick={reloadOrders}>更新訂單</button></div>
          <OrdersContent view={view} groups={state.groups} onReviewed={() => setRetryCount(count => count + 1)} />
        </>}
      </div>
    </StudentShell>
  );
}

function OrdersContent({ view, groups, onReviewed }: { view: OrdersView; groups: OrderGroups; onReviewed: () => void }) {
  const { currentOrders, pastOrderWeeks } = groups;
  const [filter, setFilter] = useState<(typeof filters)[number]>(filters[0]);

  // 訂單是用戶端載入的，帶著 #order-… 進來時要等卡片出現後再捲過去。
  useEffect(() => {
    if (!window.location.hash) return;
    const visibleOrders = view === "history" ? pastOrderWeeks.flatMap(([, orders]) => orders) : currentOrders;
    const target = visibleOrders.find(({ order }) => (
      window.location.hash === `#${encodeURIComponent(`order-${order.id}`)}`
    ));
    if (target) document.getElementById(`order-${target.order.id}`)?.scrollIntoView();
  }, [view, currentOrders, pastOrderWeeks]);

  if (view === "history") {
    return (
      <div className="student-orders-history">
        {pastOrderWeeks.length === 0 && <p className="student-orders-empty">目前沒有歷史訂單。</p>}
        {pastOrderWeeks.map(([week, orders]) => (
          <section key={week} aria-labelledby={`orders-${week}`}>
            <h2 id={`orders-${week}`}>{orderWeek(week)}</h2>
            <div className="student-orders-list">
              {orders.map(({ order, card }) => (
                <OrderCard key={order.id} order={order} card={card} expanded={order.status !== "collected"} onReviewed={onReviewed} />
              ))}
            </div>
          </section>
        ))}
      </div>
    );
  }

  const pending = filter.key === "pending";
  const collectedOrders = currentOrders.filter(({ order }) => order.status === "collected");
  const pendingOrders = currentOrders.filter(({ order }) => order.status !== "collected");
  const ordersByFilter = { pending: pendingOrders, collected: collectedOrders };
  const filterOrders = ordersByFilter[filter.key];
  const carriedOrders = pastOrderWeeks.flatMap(([, orders]) => orders.filter(({ order }) => order.status !== "collected"));
  const firstCarriedOrder = carriedOrders[0];
  return (
    <>
      <div className="round-switch student-order-filters" role="group" aria-label="本週訂單狀態">
        {filters.map(option => (
          <button key={option.key} type="button" onClick={() => setFilter(option)} aria-pressed={filter === option} aria-controls="this-week-orders">
            {option.label} <span>{ordersByFilter[option.key].length}</span>
          </button>
        ))}
      </div>
      {pending && firstCarriedOrder && (
        <Link className="student-order-carried" href={`/student/orders/history#${encodeURIComponent(`order-${firstCarriedOrder.order.id}`)}`}>
          <span>有 {carriedOrders.length} 筆跨週訂單待取餐</span><strong>到歷史訂單查看 <span aria-hidden="true">→</span></strong>
        </Link>
      )}
      <section id="this-week-orders" className="student-orders-list" aria-label={`本週${filter.label}訂單`}>
        {filterOrders.length === 0 && <p className="student-orders-empty">本週還沒有{filter.label}訂單。</p>}
        {filterOrders.map(({ order, card }, index) => (
          <OrderCard key={order.id} order={order} card={card} expanded={pending && index === 0} onReviewed={onReviewed} />
        ))}
      </section>
    </>
  );
}

function OrderCard({ order, card, expanded = false, onReviewed }: CardOrder & { expanded?: boolean; onReviewed: () => void }) {
  const collected = order.status === "collected";
  // 訂單狀態以 GET /api/orders 為準；階段只在待取餐時才採用推導結果。
  const stageKey = collected ? "collected" : card.stage === "collected" ? "ready" : card.stage;
  const stageIndex = progressSteps.findIndex(([key]) => key === stageKey);
  const stage = pickupStages[stageKey];
  const pickupDate = card.service_date === taipeiDay.format(new Date()) ? "今天" : orderDate(card.service_date);
  const pickupTime = `${pickupDate} ${pickupSlotLabels[card.slot]} ${card.start_time}–${card.end_time}`;
  const summary = order.items.map(item => `${item.item_name} × ${item.quantity}`).join("、");

  return (
    <details id={`order-${order.id}`} className="student-order-card" open={expanded || undefined} data-stage={stageKey}>
      <summary className="student-order-summary">
        <Image className="student-order-photo" src={orderPhotos.get(card.vendor_name) ?? defaultOrderPhoto} width={64} height={64} alt="" />
        <span className="student-order-identity">
          <strong>{card.vendor_name}</strong>
          {collected && <span>{orderDate(order.created_at)} 下單 · {summary}</span>}
          <span>{card.location_name} · {pickupTime}</span>
        </span>
        <span className="student-order-summary-end">
          <span className="student-order-status">{stage.label}</span>
          {collected && <strong className="student-order-list-total">{amount(order.total_amount)}</strong>}
        </span>
        <span className="student-order-chevron" aria-hidden="true" />
      </summary>

      <div className="student-order-body">
        {!collected && (
          <div className="student-order-progress">
            <h2>{stage.message}</h2>
            <ol aria-label="取餐進度">
              {progressSteps.map(([key, step], index) => (
                <li key={key} data-done={index < stageIndex} aria-current={index === stageIndex ? "step" : undefined}>
                  <span aria-hidden="true">{index < stageIndex ? "✓" : index + 1}</span>{step.label}
                </li>
              ))}
            </ol>
          </div>
        )}

        <div className="student-order-breakdown" data-ticket={!collected}>
          {!collected && (
            <div className="student-pickup-ticket">
              <span>取餐號碼</span>
              <strong>{card.pickup_number}</strong>
              <p>{stageKey === "ready" ? "到餐車時請出示此號碼" : "餐點備妥後，到餐車出示此號碼"}</p>
            </div>
          )}
          <div className="student-order-receipt">
            <h3>餐點明細</h3>
            <ul>
              {order.items.map(item => (
                <li key={item.menu_item_id}>
                  <span>{item.item_name}<small>{amount(item.unit_price)} × {item.quantity}</small></span>
                  <strong>{amount(item.unit_price * item.quantity)}</strong>
                </li>
              ))}
            </ul>
            <div className="student-order-total"><span>預訂金額</span><strong>{amount(order.total_amount)}</strong></div>
          </div>
        </div>

        <dl className="student-order-meta">
          <div><dt>訂單編號</dt><dd>{order.id}</dd></div>
          <div><dt>下單時間</dt><dd><time dateTime={order.created_at}>{orderTime(order.created_at)}</time></dd></div>
          <div><dt>取餐地點</dt><dd>{card.location_name}</dd></div>
          <div><dt>取餐時段</dt><dd>{pickupTime}</dd></div>
          {collected && order.collected_at && <div><dt>實際取餐時間</dt><dd><time dateTime={order.collected_at}>{orderTime(order.collected_at)}</time></dd></div>}
        </dl>
        {collected && (card.review || order.can_review) && <OrderReview orderId={order.id} truckName={card.vendor_name} review={card.review} onReviewed={onReviewed} />}
      </div>
    </details>
  );
}

type ReviewContent = NonNullable<StudentOrderCard["review"]>;

function OrderReview({ orderId, truckName, review: savedReview, onReviewed }: {
  orderId: string;
  truckName: string;
  review: ReviewContent | null;
  onReviewed: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [rating, setRating] = useState(0);
  const [submitted, setSubmitted] = useState<ReviewContent | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const review = savedReview ?? submitted;
  const heading = `review-${orderId}`;

  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!rating || busy) return;
    const comment = String(new FormData(event.currentTarget).get("comment") ?? "").trim();
    setBusy(true);
    setError("");
    try {
      const saved = await submitOrderReview(orderId, rating, comment);
      dialog.current?.close();
      setSubmitted({ rating: saved.rating, comment: saved.comment });
      onReviewed();
    } catch (cause) {
      // 已有評論（例如在另一個分頁送過）：重新載入後會顯示資料庫裡的那一則。
      if (cause instanceof StudentOrdersApiError && cause.code === "REVIEW_ALREADY_EXISTS") onReviewed();
      setError(cause instanceof StudentOrdersApiError ? cause.message : "評論送出失敗，請重試。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="student-order-review">
      {review && <span>✓ 已評論</span>}
      <button className={review ? "btn btn-secondary" : "btn btn-primary"} type="button" onClick={() => dialog.current?.showModal()}>
        {review ? "查看我的評論" : "填寫評論"}
      </button>
      <dialog ref={dialog} className="student-order-dialog" aria-labelledby={heading}
        onCancel={event => { if (busy) event.preventDefault(); }} onClose={() => { setRating(0); setError(""); }}>
        <button className="drawer-close" type="button" aria-label="關閉評論" disabled={busy} onClick={() => dialog.current?.close()}>×</button>
        <h2 id={heading}>{review ? "我的評論" : "填寫評論"}</h2>
        <p>{truckName} · {orderId}</p>
        {review ? (
          <div className="student-review-content">
            <strong aria-label={`${review.rating} 星`}>{"★".repeat(review.rating)}</strong>
            {review.comment && <p>{review.comment}</p>}
          </div>
        ) : (
          <form onSubmit={submitReview}>
            <fieldset disabled={busy}>
              <legend>評分</legend>
              {[1, 2, 3, 4, 5].map(stars => (
                <label key={stars} data-filled={stars <= rating}>
                  <input type="radio" name={`stars-${orderId}`} value={stars} aria-label={`${stars} 星`} required checked={rating === stars} onChange={() => setRating(stars)} />
                  <span aria-hidden="true">★</span>
                </label>
              ))}
            </fieldset>
            <label className="student-review-comment">用餐心得（選填）<textarea name="comment" rows={3} maxLength={300} disabled={busy} /></label>
            {error && <p role="alert">{error}</p>}
            <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? "送出中…" : "送出評論"}</button>
          </form>
        )}
      </dialog>
    </div>
  );
}
