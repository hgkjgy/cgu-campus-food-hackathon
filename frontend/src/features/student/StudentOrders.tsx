"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Slot, StudentOrderPickup } from "../../../../contract";
import { StudentShell } from "./StudentShell";
import { StudentOrderReview } from "./StudentOrderReview";
import { studentLoginHref, useStudentDemo } from "./StudentDemo";
import { currentOrders, demoWeekStart, orderDate, orderDemoDate, orderTime, orderWeek, pastOrderWeeks, pickupStages, type DemoOrder } from "./student-order-demo";
import { fetchStudentOrders, groupStudentOrders, StudentOrdersApiError, type StudentApiOrder } from "./student-orders-api";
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

type OrdersView = (typeof orderPages)[number]["view"];
type OrdersProps = { view: OrdersView; loadPickupsAction?: () => Promise<StudentOrderPickup[]> };
type PickupByEvent = ReadonlyMap<string, StudentOrderPickup>;
const pickupSlotLabels: Record<Slot, string> = { lunch: "午餐", dinner: "晚餐" };

export function StudentOrders(props: OrdersProps) {
  const { student } = useStudentDemo();
  return <StudentOrdersView key={props.loadPickupsAction ? student : undefined} {...props} />;
}

function StudentOrdersView({ view, loadPickupsAction }: OrdersProps) {
  const useOrdersApi = Boolean(loadPickupsAction);
  const [apiState, setApiState] = useState<ApiOrdersState>({ phase: "loading" });
  const [retryCount, setRetryCount] = useState(0);
  const [submittedReviews, setSubmittedReviews] = useState<Record<string, string>>({});
  const returnTo = view === "history" ? "/student/orders/history" : "/student/orders";

  useEffect(() => {
    if (!loadPickupsAction) return;

    const controller = new AbortController();
    void fetchStudentOrders(controller.signal)
      .then(async orders => {
        if (controller.signal.aborted) return;
        const pickups = orders.length ? await loadPickupsAction().catch(() => []) : [];
        if (!controller.signal.aborted) {
          setApiState({
            phase: "success",
            groups: groupStudentOrders(orders, new Date()),
            pickupByEvent: new Map(pickups.map(pickup => [pickup.event_id, pickup])),
          });
        }
      })
      .catch(error => {
        if (!controller.signal.aborted) setApiState({
          phase: "error",
          message: error instanceof Error ? error.message : "訂單載入失敗。",
          needsLogin: error instanceof StudentOrdersApiError && error.status === 401,
        });
      });
    return () => controller.abort();
  }, [loadPickupsAction, retryCount]);

  const weekStart = useOrdersApi ? apiState.phase === "success" ? apiState.groups.weekStart : null : demoWeekStart;

  const [filter, setFilter] = useState<(typeof filters)[number]>(filters[0]);
  const history = view === "history";
  const pending = filter.key === "pending";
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

        {useOrdersApi && apiState.phase === "loading" && <p className="student-orders-sync" role="status">正在載入訂單…</p>}
        {useOrdersApi && apiState.phase === "error" && <div className="student-orders-sync">
          <p role="alert">{apiState.message}</p>
          {apiState.needsLogin ? <Link className="btn btn-primary" href={studentLoginHref(returnTo)}>學生登入</Link>
          : <button className="btn btn-outline" type="button" onClick={() => {
            setApiState({ phase: "loading" });
            setRetryCount(count => count + 1);
          }}>重新載入</button>}
        </div>}
        {useOrdersApi && apiState.phase === "success" && <>
          <button className="btn btn-outline" type="button" onClick={() => setRetryCount(count => count + 1)}>更新訂單</button>
          <ApiOrdersContent view={view} groups={apiState.groups} pickupByEvent={apiState.pickupByEvent}
            reviews={submittedReviews} onReviewed={(orderId, reviewId) => {
              if (reviewId) setSubmittedReviews(previous => ({ ...previous, [orderId]: reviewId }));
              setRetryCount(count => count + 1);
            }} />
        </>}
        {!useOrdersApi && (history ? (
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
        ))}
      </div>
    </StudentShell>
  );
}

type ApiOrdersState =
  | { phase: "loading" }
  | { phase: "success"; groups: ReturnType<typeof groupStudentOrders>; pickupByEvent: PickupByEvent }
  | { phase: "error"; message: string; needsLogin: boolean };

type ReviewActions = {
  reviews: Record<string, string>;
  onReviewed: (orderId: string, reviewId: string) => void;
};

function ApiOrdersContent({ view, groups, pickupByEvent, reviews, onReviewed }: {
  view: OrdersView;
  groups: ReturnType<typeof groupStudentOrders>;
  pickupByEvent: PickupByEvent;
} & ReviewActions) {
  const { currentOrders, pastOrderWeeks } = groups;
  useEffect(() => {
    if (!window.location.hash) return;
    const visibleOrders = view === "history" ? pastOrderWeeks.flatMap(([, orders]) => orders) : currentOrders;
    const target = visibleOrders.find(order => (
      window.location.hash === `#${encodeURIComponent(`order-${order.id}`)}`
    ));
    if (target) document.getElementById(`order-${target.id}`)?.scrollIntoView();
  }, [view, currentOrders, pastOrderWeeks]);

  if (view === "history") {
    return <div className="student-orders-history">
      {pastOrderWeeks.length === 0 && <p className="student-orders-empty">目前沒有歷史訂單。</p>}
      {pastOrderWeeks.map(([week, weekOrders]) => <section key={week} aria-labelledby={`api-orders-${week}`}>
        <h2 id={`api-orders-${week}`}>{orderWeek(week)}</h2>
        <div className="student-orders-list">
          {weekOrders.map(order => <ApiOrderCard key={order.id} order={order} pickup={pickupByEvent.get(order.event_id)}
            expanded={order.status === "reserved"} reviewed={Boolean(reviews[order.id])}
            onReviewed={reviewId => onReviewed(order.id, reviewId)} />)}
        </div>
      </section>)}
    </div>;
  }

  const carriedOrders = pastOrderWeeks.flatMap(([, orders]) => orders.filter(order => order.status === "reserved"));
  return <ApiOrdersWeek orders={currentOrders} carriedOrders={carriedOrders} pickupByEvent={pickupByEvent}
    reviews={reviews} onReviewed={onReviewed} />;
}

function ApiOrdersWeek({ orders, carriedOrders, pickupByEvent, reviews, onReviewed }: {
  orders: StudentApiOrder[];
  carriedOrders: StudentApiOrder[];
  pickupByEvent: PickupByEvent;
} & ReviewActions) {
  const [filter, setFilter] = useState<StudentApiOrder["status"]>("reserved");
  const activeOrders = orders.filter(order => order.status === filter);
  const reservedCount = orders.filter(order => order.status === "reserved").length;
  const firstCarried = carriedOrders[0];
  return <>
    <div className="round-switch student-order-filters" role="group" aria-label="本週訂單狀態">
      <button type="button" onClick={() => setFilter("reserved")} aria-pressed={filter === "reserved"} aria-controls="api-this-week-orders">
        待取餐 <span>{reservedCount}</span>
      </button>
      <button type="button" onClick={() => setFilter("collected")} aria-pressed={filter === "collected"} aria-controls="api-this-week-orders">
        已取餐 <span>{orders.length - reservedCount}</span>
      </button>
    </div>
    {filter === "reserved" && firstCarried && (
      <Link className="student-order-carried" href={`/student/orders/history#${encodeURIComponent(`order-${firstCarried.id}`)}`}>
        <span>有 {carriedOrders.length} 筆跨週訂單待取餐</span><strong>到歷史訂單查看 <span aria-hidden="true">→</span></strong>
      </Link>
    )}
    <section id="api-this-week-orders" className="student-orders-list" aria-label={`本週${filter === "reserved" ? "待取餐" : "已取餐"}訂單`}>
      {activeOrders.length === 0 && <p className="student-orders-empty">目前沒有{filter === "reserved" ? "待取餐" : "已取餐"}訂單。</p>}
      {activeOrders.map((order, index) => <ApiOrderCard key={order.id} order={order} pickup={pickupByEvent.get(order.event_id)}
        expanded={index === 0} reviewed={Boolean(reviews[order.id])} onReviewed={reviewId => onReviewed(order.id, reviewId)} />)}
    </section>
  </>;
}

function ApiOrderCard({ order, pickup, expanded = false, reviewed, onReviewed }: {
  order: StudentApiOrder;
  pickup?: StudentOrderPickup;
  expanded?: boolean;
  reviewed: boolean;
  onReviewed: (reviewId: string) => void;
}) {
  const collected = order.status === "collected";
  const summary = order.items.map(item => `${item.item_name} × ${item.quantity}`).join("、");
  const statusLabel = collected ? "已取餐" : "待取餐";
  const pickupTime = pickup
    ? `${orderDate(pickup.service_date)} ${pickupSlotLabels[pickup.slot]} ${pickup.start_time}–${pickup.end_time}`
    : null;
  return <details id={`order-${order.id}`} className="student-order-card" open={expanded || undefined} data-stage={collected ? "collected" : "accepted"}>
    <summary className="student-order-summary student-order-api-summary">
      <span className="student-order-identity">
        <strong>訂單 {order.id}</strong>
        <span>{orderDate(order.created_at)} 下單 · {summary}</span>
        {pickup && <span>{pickup.location_name} · {pickupTime}</span>}
      </span>
      <span className="student-order-summary-end">
        <span className="student-order-status">{statusLabel}</span>
        <strong className="student-order-list-total">{amount(order.total_amount)}</strong>
      </span>
      <span className="student-order-chevron" aria-hidden="true" />
    </summary>
    <div className="student-order-body">
      <div className="student-order-breakdown">
        <div className="student-order-receipt">
          <h3>餐點明細</h3>
          <ul>{order.items.map(item => <li key={item.menu_item_id}>
            <span>{item.item_name}<small>{amount(item.unit_price)} × {item.quantity}</small></span>
            <strong>{amount(item.unit_price * item.quantity)}</strong>
          </li>)}</ul>
          <div className="student-order-total"><span>預訂金額</span><strong>{amount(order.total_amount)}</strong></div>
        </div>
      </div>
      <dl className="student-order-meta">
        <div><dt>下單時間</dt><dd><time dateTime={order.created_at}>{orderTime(order.created_at)}</time></dd></div>
        {pickup ? <>
          <div><dt>取餐地點</dt><dd>{pickup.location_name}</dd></div>
          <div><dt>取餐時段</dt><dd>{pickupTime}</dd></div>
        </> : <>
          <div><dt>場次識別碼</dt><dd>{order.event_id}</dd></div>
          <div><dt>取餐資訊</dt><dd>暫時無法取得</dd></div>
        </>}
        {order.collected_at && <div><dt>實際取餐時間</dt><dd><time dateTime={order.collected_at}>{orderTime(order.collected_at)}</time></dd></div>}
      </dl>
      {(reviewed || order.review_id || order.can_review) && <div className="student-order-review">
        {reviewed || order.review_id ? <span role="status">✓ 已評論</span>
          : <StudentOrderReview orderId={order.id} onReviewed={onReviewed} />}
      </div>}
    </div>
  </details>;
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
          {collected && <span>{orderDate(order.created_at)} 下單 · {summary}</span>}
          <span>{order.pickup_location} · {pickupTime}</span>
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
          <div><dt>取餐時段</dt><dd>{pickupTime}</dd></div>
          {collected && <div><dt>實際取餐時間</dt><dd><time dateTime={order.collected_at}>{orderTime(order.collected_at)}</time></dd></div>}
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
