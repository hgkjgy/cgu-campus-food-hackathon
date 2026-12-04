"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { StudentShell } from "./StudentShell";
import { currentOrders, demoWeekStart, orderDate, orderDemoDate, orderTime, orderWeek, pastOrderWeeks, pickupStages, type DemoOrder } from "./student-order-demo";
import "./student-orders.css";

const orderPages = [
  { view: "week", title: "我的訂單", href: "/student/orders" },
  { view: "history", title: "歷史訂單", href: "/student/orders/history" },
] as const;

const filters = [
  { key: "pending", label: "待取餐", orders: currentOrders.filter(order => order.stage !== "collected") },
  { key: "collected", label: "已取餐", orders: currentOrders.filter(order => order.stage === "collected") },
] as const;

const carriedOrders = pastOrderWeeks.flatMap(([, orders]) => orders.filter(order => order.stage !== "collected"));
const firstCarriedOrder = carriedOrders[0];
const progressSteps = Object.entries(pickupStages);
const numberFormat = new Intl.NumberFormat("zh-TW");
const amount = (value: number) => `NT$ ${numberFormat.format(value)}`;

export function StudentOrders({ view }: { view: (typeof orderPages)[number]["view"] }) {
  const [filter, setFilter] = useState<(typeof filters)[number]>(filters[0]);
  const history = view === "history";
  const pending = filter.key === "pending";
  return (
    <StudentShell activePage="orders" campusPreview>
      <div className="student-orders" data-view={view}>
        <header className="lunch-poster student-orders-poster">
          <div className="lunch-poster-copy">
            <h1>{history ? "歷史訂單" : "我的訂單"}</h1>
            <p>{history ? "依下單週次查看之前的餐點與取餐紀錄。" : `本週 ${orderWeek(demoWeekStart)}`}</p>
          </div>
        </header>
        <nav className="wish-switch" aria-label="訂單頁面">
          {orderPages.map(page => (
            <Link key={page.view} href={page.href} aria-current={view === page.view ? "page" : undefined}>
              {page.title}
            </Link>
          ))}
        </nav>

        {history ? (
          <div className="student-orders-history">
            {pastOrderWeeks.length === 0 && <p className="student-orders-empty">目前沒有歷史訂單。</p>}
            {pastOrderWeeks.map(([week, orders]) => (
              <section key={week} aria-labelledby={`orders-${week}`}>
                <h2 id={`orders-${week}`}>{orderWeek(week)}</h2>
                <div className="student-orders-list">
                  {orders.map(order => <OrderCard key={order.id} order={order} expanded={order.stage !== "collected"} />)}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <>
            <div className="round-switch student-order-filters" role="group" aria-label="本週訂單狀態">
              {filters.map(option => (
                <button key={option.key} type="button" onClick={() => setFilter(option)} aria-pressed={filter === option} aria-controls="this-week-orders">
                  {option.label} <span>{option.orders.length}</span>
                </button>
              ))}
            </div>
            {pending && firstCarriedOrder && (
              <Link className="student-order-carried" href={`/student/orders/history#order-${firstCarriedOrder.id}`}>
                <span>有 {carriedOrders.length} 筆跨週訂單待取餐</span><strong>到歷史訂單查看 <span aria-hidden="true">→</span></strong>
              </Link>
            )}
            <section id="this-week-orders" className="student-orders-list" aria-label={`本週${filter.label}訂單`}>
              {filter.orders.length === 0 && <p className="student-orders-empty">本週還沒有{filter.label}訂單。</p>}
              {filter.orders.map((order, index) => <OrderCard key={order.id} order={order} expanded={pending && index === 0} />)}
            </section>
          </>
        )}
      </div>
    </StudentShell>
  );
}

function OrderCard({ order, expanded = false }: { order: DemoOrder; expanded?: boolean }) {
  const stageIndex = progressSteps.findIndex(([key]) => key === order.stage);
  const stage = pickupStages[order.stage];
  const total = order.items.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);
  const pickupDate = order.pickup_date === orderDemoDate ? "今天" : orderDate(order.pickup_date);
  const pickupTime = `${pickupDate} ${order.pickup_slot}`;
  const collected = order.stage === "collected";
  const summary = order.items.map(item => `${item.name} × ${item.quantity}`).join("、");

  return (
    <details id={`order-${order.id}`} className="student-order-card" open={expanded || undefined} data-stage={order.stage}>
      <summary className="student-order-summary">
        <Image className="student-order-photo" src={order.photo} width={64} height={64} alt="" />
        <span className="student-order-identity">
          <strong>{order.truck_name}</strong>
          <span>{collected ? `${orderDate(order.created_at)} 下單 · ${summary}` : `${order.pickup_location} · ${pickupTime}`}</span>
        </span>
        <span className="student-order-summary-end">
          <span className="student-order-status">{stage.label}</span>
          {collected && <strong className="student-order-list-total">{amount(total)}</strong>}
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
              <strong>{order.pickup_number}</strong>
              <p>{order.stage === "ready" ? "到餐車時請出示此號碼" : "餐點備妥後，到餐車出示此號碼"}</p>
            </div>
          )}
          <div className="student-order-receipt">
            <h3>餐點明細</h3>
            <ul>
              {order.items.map(item => (
                <li key={item.name}>
                  <span>{item.name}<small>{amount(item.unit_price)} × {item.quantity}</small></span>
                  <strong>{amount(item.unit_price * item.quantity)}</strong>
                </li>
              ))}
            </ul>
            <div className="student-order-total"><span>預訂金額</span><strong>{amount(total)}</strong></div>
          </div>
        </div>

        <dl className="student-order-meta">
          <div><dt>訂單編號</dt><dd>{order.id}</dd></div>
          <div><dt>下單時間</dt><dd><time dateTime={order.created_at}>{orderTime(order.created_at)}</time></dd></div>
          <div><dt>取餐地點</dt><dd>{order.pickup_location}</dd></div>
          <div><dt>{collected ? "取餐時間" : "取餐時段"}</dt><dd>{collected ? <time dateTime={order.collected_at}>{orderTime(order.collected_at)}</time> : pickupTime}</dd></div>
        </dl>
        {collected && <OrderReview order={order} />}
      </div>
    </details>
  );
}

function OrderReview({ order }: { order: Extract<DemoOrder, { stage: "collected" }> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [rating, setRating] = useState(0);
  const [preview, setPreview] = useState<{ rating: number; comment: string } | null>(null);
  const shownReview = order.review ?? preview;
  const heading = `review-${order.id}`;

  function previewReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (rating) setPreview({ rating, comment: String(new FormData(event.currentTarget).get("comment") ?? "").trim() });
  }

  return (
    <div className="student-order-review">
      {order.review && <span>✓ 已評論</span>}
      <button className={order.review ? "btn btn-secondary" : "btn btn-primary"} type="button" onClick={() => dialog.current?.showModal()}>
        {order.review ? "查看我的評論" : "填寫評論"}
      </button>
      <dialog ref={dialog} className="student-order-dialog" aria-labelledby={heading} onClose={() => { setPreview(null); setRating(0); }}>
        <button className="drawer-close" type="button" aria-label="關閉評論" onClick={() => dialog.current?.close()}>×</button>
        <h2 id={heading}>{order.review ? "我的評論" : shownReview ? "評論預覽" : "填寫評論"}</h2>
        <p>{order.truck_name} · {order.id}</p>
        {shownReview ? (
          <div className="student-review-content">
            <strong aria-label={`${shownReview.rating} 星`}>{"★".repeat(shownReview.rating)}</strong>
            {shownReview.comment && <p>{shownReview.comment}</p>}
          </div>
        ) : (
          <form onSubmit={previewReview}>
            <fieldset>
              <legend>評分</legend>
              {[1, 2, 3, 4, 5].map(stars => (
                <label key={stars} data-filled={stars <= rating}>
                  <input type="radio" name={`stars-${order.id}`} value={stars} aria-label={`${stars} 星`} required checked={rating === stars} onChange={() => setRating(stars)} />
                  <span aria-hidden="true">★</span>
                </label>
              ))}
            </fieldset>
            <label className="student-review-comment">用餐心得（選填）<textarea name="comment" rows={3} maxLength={300} /></label>
            <button className="btn btn-primary" type="submit">預覽評論</button>
          </form>
        )}
      </dialog>
    </div>
  );
}
