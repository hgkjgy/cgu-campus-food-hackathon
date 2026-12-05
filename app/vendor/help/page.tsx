import Link from "next/link";
import { VendorShell } from "../../../frontend/src/features/vendor/VendorShell";

const guides = [
  {
    icon: "總",
    title: "廠商總覽",
    href: "/vendor/dashboard",
    steps: [
      "上方顯示下一場進駐的日期、場地與午晚餐時段。",
      "四張統計卡分別是下次進駐、待審核申請、已上架商品與待處理訂單，點卡片可直接前往對應頁面。",
      "「本週進駐行事曆」以綠色標示已核准、橘色標示待審核。",
    ],
  },
  {
    icon: "日",
    title: "進駐行事曆與校方邀請",
    href: "/vendor/applications",
    steps: [
      "用左右箭頭切換週次，點日期查看當天各場地的午餐（11:00–14:00）與晚餐（17:00–20:00）空位。",
      "在空位按「申請進駐」並確認，申請會以「待審核」出現在「我的進駐申請」，校方核准後會變成場次。",
      "被退回的申請會顯示退回原因。",
      "頁面下方的「校方邀請」可以按「接受」或「婉拒」，兩者都會先跳出確認視窗；婉拒時可填寫原因。",
    ],
  },
  {
    icon: "菜",
    title: "商品管理",
    href: "/vendor/products",
    steps: [
      "按「新增商品」填寫餐點名稱、整數價格並上傳餐點圖片，備註可不填。",
      "按商品旁的「編輯」可修改名稱、價格、圖片或備註；改價不影響已成立的訂單。",
      "也可以上傳一張菜單照片辨識：辨識結果只是草稿，模糊的價格會留空，請補齊並確認後才會正式上架。",
    ],
  },
  {
    icon: "單",
    title: "訂單管理",
    href: "/vendor/orders",
    steps: [
      "上方切換進駐日期；同一天有多個場次時，依場地與午晚餐分開顯示。",
      "每個場次會顯示訂單筆數、餐點份數、預訂金額與備餐清單。",
      "學生到場取餐後按「確認取餐」，學生就能在自己的訂單裡留下評論。",
    ],
  },
];

export default function VendorHelpPage() {
  return (
    <VendorShell activePage="help">
      <div className="page-intro">
        <div>
          <h1>使用說明</h1>
          <p className="page-lead">從申請進駐、上架商品到接單取餐，各頁的操作方式整理如下。</p>
        </div>
      </div>

      <section className="vendor-help-flow vendor-dashboard-card" aria-labelledby="vendor-help-flow-title">
        <h2 id="vendor-help-flow-title">建議操作順序</h2>
        <ol>
          <li>到「進駐行事曆」挑選空位送出申請，或接受校方邀請。</li>
          <li>到「商品管理」上架餐點，或拍菜單辨識後確認上架。</li>
          <li>校方核准後，學生即可在該場次預訂。</li>
          <li>到「訂單管理」查看備餐份數，學生取餐時按「確認取餐」。</li>
        </ol>
      </section>

      <div className="vendor-help-grid">
        {guides.map(guide => (
          <section className="vendor-dashboard-card vendor-help-card" key={guide.href} aria-labelledby={`help-${guide.icon}`}>
            <div className="vendor-dashboard-card-head">
              <h2 id={`help-${guide.icon}`}><span className="vendor-help-icon" aria-hidden="true">{guide.icon}</span>{guide.title}</h2>
              <Link className="btn btn-outline btn-sm" href={guide.href}>前往</Link>
            </div>
            <ul>
              {guide.steps.map(step => <li key={step}>{step}</li>)}
            </ul>
          </section>
        ))}
      </div>
    </VendorShell>
  );
}
