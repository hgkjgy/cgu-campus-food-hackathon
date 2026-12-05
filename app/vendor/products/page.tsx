import Link from "next/link";
import { cookies } from "next/headers";
import { getVendorDemoData } from "../../../backend/features/vendors/demo-workspace";
import { VendorProducts } from "../../../frontend/src/features/vendor/VendorProducts";
import { VendorShell } from "../../../frontend/src/features/vendor/VendorShell";

export default async function VendorProductsPage() {
  const workspace = await getVendorDemoData({ cookies: await cookies() });

  return (
    <VendorShell activePage="products">
      <div className="page-intro">
        <div>
          <h1>商品管理</h1>
          <p className="page-lead">查看餐點與價格。重新整理頁面會清除展示變更。</p>
        </div>
        <span className="status-pill"><span className="status-dot" />展示模式</span>
      </div>

      {!workspace ? (
        <section className="vendor-dashboard-card">
          <p>請登入餐車帳號查看商品。</p>
          <Link className="btn btn-primary" href="/login">前往登入</Link>
        </section>
      ) : (
        <VendorProducts initialItems={workspace.menu_items} />
      )}
    </VendorShell>
  );
}
