import Link from "next/link";
import { StudentShell } from "../frontend/src/features/student/StudentShell";

export default function HomePage() {
  return (
    <StudentShell activePage="calendar">
      <div className="page-intro">
        <div>
          <p className="eyebrow">STUDENT EXPERIENCE / C 部分</p>
          <h1>今天想吃哪一台餐車？</h1>
          <p className="page-lead">先選場次，再用熟悉的訂購方式挑餐點、調整份數，取餐後留下評論。</p>
        </div>
        <span className="status-pill"><span className="status-dot" />展示資料</span>
      </div>
      <section className="hero-banner" aria-label="學生端功能導覽">
        <div className="hero-copy">
          <p className="eyebrow eyebrow-light">長庚校園餐車</p>
          <h2>把午餐留在校園裡</h2>
          <p>查看今天進駐的餐車，預訂完成後到現場快速取餐。</p>
          <Link className="btn btn-light" href="/student/calendar">查看今日場次 <span aria-hidden="true">→</span></Link>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="hero-sun" />
          <div className="hero-steam hero-steam-one" />
          <div className="hero-steam hero-steam-two" />
          <div className="hero-truck">🍱</div>
          <div className="hero-wheel hero-wheel-one" />
          <div className="hero-wheel hero-wheel-two" />
        </div>
      </section>
      <section className="quick-grid" aria-label="學生端頁面入口">
        <Link className="quick-card" href="/student/calendar">
          <span className="quick-icon quick-icon-blue">▦</span>
          <span><strong>餐車行事曆</strong><small>查看日期、地點與評論</small></span>
          <span className="quick-arrow">→</span>
        </Link>
        <Link className="quick-card" href="/student/events/event_001">
          <span className="quick-icon quick-icon-orange">＋</span>
          <span><strong>餐點預訂</strong><small>像購物車一樣調整份數</small></span>
          <span className="quick-arrow">→</span>
        </Link>
        <Link className="quick-card" href="/student/wishes">
          <span className="quick-icon quick-icon-yellow">♡</span>
          <span><strong>校園許願池</strong><small>投餐點種類，或推薦一台餐車</small></span>
          <span className="quick-arrow">→</span>
        </Link>
        <Link className="quick-card" href="/student/orders">
          <span className="quick-icon quick-icon-green">✓</span>
          <span><strong>我的訂單</strong><small>查看取餐與評論狀態</small></span>
          <span className="quick-arrow">→</span>
        </Link>
      </section>
    </StudentShell>
  );
}
