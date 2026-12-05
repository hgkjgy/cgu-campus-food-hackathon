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

  return (
    <div>
      <h4>備餐清單</h4>
      <dl className="vendor-prep-list">
        {[...prepItems].map(([key, item]) => (
          <div key={key}>
            <dt>{item.name}<small>單價 {`NT$ ${amountFormat.format(item.unitPrice)}`}</small></dt>
            <dd><strong>{item.remaining} 份待取餐</strong><small>共預訂 {item.quantity} 份</small></dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
