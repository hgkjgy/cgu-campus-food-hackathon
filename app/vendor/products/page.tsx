import Link from "next/link";
import { listMenuItems } from "../../../backend/features/menu/service";
import { getDb } from "../../../backend/shared/db";
import { getPageUser } from "../../../backend/shared/page-auth";
import { VendorProducts } from "../../../frontend/src/features/vendor/VendorProducts";
import { VendorShell } from "../../../frontend/src/features/vendor/VendorShell";

export default async function VendorProductsPage() {
  const user = await getPageUser();
  const isVendor = user?.role === "vendor";
  const items = isVendor ? await getDb().then(db => listMenuItems(db, user, null)).catch(() => null) : null;

  return (
    <VendorShell activePage="products">
      <div className="page-intro">
        <div>
          <h1>商品管理</h1>
          <p className="page-lead">新增餐點與更新價格，學生可在場次菜單查看。</p>
        </div>
      </div>

      {!isVendor ? (
        <section className="vendor-dashboard-card">
          <p>請登入餐車帳號查看商品。</p>
          <Link className="btn btn-primary" href="/login">前往登入</Link>
        </section>
      ) : items === null ? (
        <section className="vendor-dashboard-card">
          <p role="alert">目前無法載入商品，請重新整理後再試。</p>
        </section>
      ) : (
        <VendorProducts initialItems={items} />
      )}
    </VendorShell>
  );
}
