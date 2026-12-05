import Link from "next/link";
import { VendorGreeting, VendorShell } from "./VendorShell";

type WeekDay = { day: string; date: string; state: string; label: string; location?: string; slot?: string };

const weekDays: WeekDay[] = [
  { day: "一", date: "12/01", state: "empty", label: "未開放" },
  { day: "二", date: "12/02", state: "empty", label: "未開放" },
  { day: "三", date: "12/03", state: "empty", label: "未開放" },
  { day: "四", date: "12/04", state: "empty", label: "未開放" },
  { day: "五", date: "12/05", state: "approved", label: "已核准", location: "明德樓", slot: "午餐" },
  { day: "六", date: "12/06", state: "pending", label: "待審核", location: "蘊德樓", slot: "晚餐" },
  { day: "日", date: "12/07", state: "empty", label: "未開放" },
] as const;

const todos = [
  { tone: "warning", icon: "!", title: "有 1 筆進駐申請等待校方回覆", detail: "12/06・蘊德樓・晚餐", href: "/vendor/applications" },
  { tone: "info", icon: "單", title: "有 2 筆學生預訂待備餐", detail: "12/05・明德樓・午餐", href: "/vendor/orders" },
  { tone: "success", icon: "✓", title: "本週已核准 1 個進駐場次", detail: "可以查看場次與訂單", href: "/vendor/applications" },
];

export function VendorDashboard() {
  return (
    <VendorShell activePage="dashboard">
      <div className="vendor-dashboard">
        <section className="vendor-welcome-card">
          <div>
            <p className="eyebrow">2026 年 12 月 5 日・展示資料</p>
            <VendorGreeting />
            <p className="vendor-welcome-sub"><span aria-hidden="true">餐</span>下一場進駐是 12 月 5 日（五）・明德樓・午餐 11:00–14:00</p>
          </div>
          <div className="vendor-welcome-actions"><Link className="btn btn-primary" href="/vendor/applications">查看進駐行事曆</Link><Link className="btn btn-outline" href="/vendor/orders">當次進駐管理 <span aria-hidden="true">→</span></Link></div>
        </section>

        <section className="vendor-stat-grid" aria-label="營運摘要">
          <Link className="vendor-stat-card" href="/vendor/applications"><span className="vendor-stat-top"><span>下次進駐日期</span><b className="vendor-stat-icon vendor-stat-icon-primary">日</b></span><strong>12/05</strong><small>明德樓・午餐 <span>→</span></small></Link>
          <Link className="vendor-stat-card" href="/vendor/applications"><span className="vendor-stat-top"><span>待審核申請</span><b className="vendor-stat-icon vendor-stat-icon-warning">時</b></span><strong>1</strong><small>筆等待校方回覆 <span>→</span></small></Link>
          <Link className="vendor-stat-card" href="/vendor/products"><span className="vendor-stat-top"><span>正式商品</span><b className="vendor-stat-icon vendor-stat-icon-success">菜</b></span><strong>2</strong><small>份餐點已上架 <span>→</span></small></Link>
          <Link className="vendor-stat-card" href="/vendor/orders"><span className="vendor-stat-top"><span>待處理訂單</span><b className="vendor-stat-icon vendor-stat-icon-info">單</b></span><strong>2</strong><small>已預訂・待備餐 <span>→</span></small></Link>
        </section>

        <section className="vendor-dashboard-card">
          <div className="vendor-dashboard-card-head"><div><h2>本週進駐行事曆</h2><p>2026/12/01–2026/12/07</p></div><div className="vendor-week-controls"><button type="button" className="vendor-icon-button" aria-label="上一週">‹</button><button type="button" className="btn btn-primary btn-sm">本週</button><button type="button" className="vendor-icon-button" aria-label="下一週">›</button><Link className="btn btn-outline btn-sm" href="/vendor/applications">完整行事曆 <span aria-hidden="true">→</span></Link></div></div>
          <div className="vendor-status-legend"><span><i className="legend-dot legend-dot-approved" />已核准</span><span><i className="legend-dot legend-dot-pending" />待審核</span><span><i className="legend-dot legend-dot-empty" />未開放</span></div>
          <div className="vendor-week-grid">{weekDays.map((item) => <div className={`vendor-week-day is-${item.state}`} key={item.date}><div className="vendor-week-day-head"><small>星期{item.day}</small><strong>{item.date}</strong></div>{item.location ? <div className="vendor-week-slot"><b>{item.label}</b><span>{item.location}</span><small>{item.slot}</small></div> : <div className="vendor-week-empty">{item.label}</div>}</div>)}</div>
        </section>

        <div className="vendor-dashboard-columns">
          <section className="vendor-dashboard-card"><div className="vendor-dashboard-card-head"><h2>待辦事項</h2><span className="vendor-count-pill">{todos.length}</span></div><div className="vendor-todo-list">{todos.map((todo) => <Link className="vendor-todo-item" href={todo.href} key={todo.title}><b className={`vendor-todo-icon is-${todo.tone}`}>{todo.icon}</b><span><strong>{todo.title}</strong><small>{todo.detail}</small></span><span className="vendor-todo-arrow" aria-hidden="true">›</span></Link>)}</div></section>
          <section className="vendor-dashboard-card"><div className="vendor-dashboard-card-head"><h2>最新訂單</h2><Link className="btn btn-outline btn-sm" href="/vendor/orders">全部訂單 <span aria-hidden="true">→</span></Link></div><div className="vendor-order-list"><Link className="vendor-order-item" href="/vendor/orders"><span><strong>#order_002</strong><small>招牌餐盒 × 2</small><small>取餐 12/05 午餐・預訂金額 NT$160</small></span><b className="vendor-order-status">待備餐</b></Link><Link className="vendor-order-item" href="/vendor/orders"><span><strong>#order_001</strong><small>招牌餐盒 × 1</small><small>取餐 12/05 午餐・預訂金額 NT$80</small></span><b className="vendor-order-status is-collected">已取餐</b></Link></div></section>
        </div>

        <section className="vendor-quick-actions"><div><p className="eyebrow">快速操作</p><h2>接著要處理什麼？</h2></div><div className="vendor-quick-action-list"><Link className="vendor-quick-action" href="/vendor/applications"><b>日</b><span><strong>申請進駐</strong><small>選擇日期、場地與時段</small></span><span>→</span></Link><Link className="vendor-quick-action" href="/vendor/products"><b>菜</b><span><strong>管理商品</strong><small>新增餐點或調整價格</small></span><span>→</span></Link><Link className="vendor-quick-action" href="/vendor/orders"><b>單</b><span><strong>查看訂單</strong><small>備餐與確認取餐</small></span><span>→</span></Link></div></section>
      </div>
    </VendorShell>
  );
}
