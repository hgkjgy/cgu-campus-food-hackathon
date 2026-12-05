import type { Order, OrderItem } from "../../../../contract";

type PrepOrder = Pick<Order, "status"> & {
  items: Pick<OrderItem, "menu_item_id" | "item_name" | "unit_price" | "quantity">[];
};

const amountFormat = new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 0 });

export function VendorPrepList({ orders }: { orders: PrepOrder[] }) {
  const prepItems = new Map<string, { name: string; unitPrice: number; quantity: number; remaining: number }>();
  for (const order of orders) {
    for (const item of order.items) {
      const key = JSON.stringify([item.menu_item_id, item.item_name, item.unit_price]);
      const prep = prepItems.get(key) ?? { name: item.item_name, unitPrice: item.unit_price, quantity: 0, remaining: 0 };
      prep.quantity += item.quantity;
      if (order.status === "reserved") prep.remaining += item.quantity;
      prepItems.set(key, prep);
    }
  }

  const rows = [...prepItems];
  const totalRemaining = rows.reduce((sum, [, item]) => sum + item.remaining, 0);
  const totalQuantity = rows.reduce((sum, [, item]) => sum + item.quantity, 0);
  return (
    <dl className="vendor-prep-list">
      {rows.map(([key, item]) => (
        <div key={key} className={item.remaining === 0 ? "is-done" : undefined}>
          <dt>{item.name}<small>單價 {`NT$ ${amountFormat.format(item.unitPrice)}`}</small></dt>
          <dd><strong>{item.remaining} 份待取餐</strong><small>共預訂 {item.quantity} 份</small></dd>
        </div>
      ))}
      <div className="vendor-prep-total">
        <dt>合計</dt>
        <dd><strong>{totalRemaining} 份待取餐</strong><small>共預訂 {totalQuantity} 份</small></dd>
      </div>
    </dl>
  );
}
