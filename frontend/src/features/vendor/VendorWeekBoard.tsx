import Link from "next/link";
import type { Slot } from "../../../../contract";

type Cell = { location_id: string; service_date: string; slot: Slot };
export type WeekBoardData = {
  reference_time: string;
  locations: readonly { id: string; name: string }[];
  slot_definitions: readonly { id: Slot; start_time: string; end_time: string }[];
  taken_slots: readonly Cell[];
  events: readonly (Cell & { id: string })[];
  applications: readonly (Cell & { id: string; status: string; reject_reason: string | null })[];
  invitations: readonly (Cell & { id: string })[];
};

// 週行事曆格子的顯示狀態（畫面用，非資料庫狀態值）
export const slotStatusMeta = {
  open: { label: "可申請", icon: "+" },
  pending: { label: "審核中", icon: "◷" },
  approved: { label: "已核准", icon: "✓" },
  invited: { label: "校方邀請", icon: "✉" },
  rejected: { label: "未通過", icon: "✕" },
  full: { label: "已滿額", icon: "—" },
  past: { label: "已結束", icon: "◷" },
} satisfies Record<string, { label: string; icon: string }>;
type SlotStatus = keyof typeof slotStatusMeta;
const legendOrder: SlotStatus[] = ["open", "pending", "approved", "invited", "rejected", "full"];
const weekdays = ["日", "一", "二", "三", "四", "五", "六"];
const slotNames: Record<Slot, string> = { lunch: "午餐", dinner: "晚餐" };

const key = ({ location_id, service_date, slot }: Cell) => `${location_id}/${service_date}/${slot}`;

function PinIcon() {
  return <svg className="vendor-slot-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.5" /></svg>;
}
function ClockIcon() {
  return <svg className="vendor-slot-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
}

export function SlotLegend() {
  return (
    <div className="vendor-slot-legend" aria-label="狀態圖例">
      {legendOrder.map(status => (
        <span key={status} className={`vendor-slot-badge is-${status}`}><span aria-hidden="true">{slotStatusMeta[status].icon}</span>{slotStatusMeta[status].label}</span>
      ))}
    </div>
  );
}

export function VendorWeekBoard({ days, data }: { days: readonly string[]; data: WeekBoardData }) {
  const today = data.reference_time.slice(0, 10);
  const now = data.reference_time.slice(11, 16);
  const own = new Map(data.events.map(event => [key(event), event]));
  const applied = new Map(data.applications.filter(row => row.status !== "approved").map(row => [key(row), row]));
  const invited = new Map(data.invitations.map(row => [key(row), row]));
  const taken = new Set(data.taken_slots.map(key));

  function cellOf(cell: Cell, endTime: string) {
    const id = key(cell);
    const event = own.get(id);
    if (event) return { status: "approved" as const, meta: "你的進駐・查看訂單", href: `/vendor/orders?date=${cell.service_date}` };
    const ended = cell.service_date < today || (cell.service_date === today && endTime <= now);
    const application = applied.get(id);
    if (application?.status === "pending") return { status: "pending" as const, meta: "已送出申請・等待校方審核", href: `/vendor/applications?date=${cell.service_date}` };
    if (taken.has(id)) return { status: "full" as const, meta: "已有其他餐車進駐", href: null };
    if (ended) return { status: "past" as const, meta: "場次已結束", href: null };
    if (invited.has(id)) return { status: "invited" as const, meta: "校方邀請・點擊回覆", href: "/vendor/applications#vendor-invitations" };
    if (application?.status === "rejected") return { status: "rejected" as const, meta: application.reject_reason ? `退回：${application.reject_reason}` : "查看原因或重新申請", href: `/vendor/applications?date=${cell.service_date}` };
    return { status: "open" as const, meta: "尚有空位・點擊申請", href: `/vendor/applications?date=${cell.service_date}` };
  }

  return (
    <div className="vendor-board-week">
      {days.map(date => {
        const weekday = weekdays[new Date(`${date}T00:00:00Z`).getUTCDay()];
        const isToday = date === today;
        const cells = data.slot_definitions.flatMap(slot => data.locations.map(location => ({
          location, slot, ...cellOf({ location_id: location.id, service_date: date, slot: slot.id }, slot.end_time),
        })));
        return (
          <div className="vendor-board-day" key={date}>
            <div className={`vendor-board-day-head${isToday ? " is-today" : ""}`}>
              <div><small>星期{weekday}</small><strong><time dateTime={date}>{Number(date.slice(5, 7))}/{Number(date.slice(8, 10))}</time></strong></div>
              {isToday && <span className="vendor-today-tag">今天</span>}
            </div>
            <div className="vendor-board-slots">
              {cells.map(({ location, slot, status, meta, href }) => {
                const label = `${date} ${location.name} ${slotNames[slot.id]} ${slot.start_time}–${slot.end_time}，${slotStatusMeta[status].label}`;
                const body = (
                  <>
                    <span className={`vendor-slot-badge is-${status}`}><span aria-hidden="true">{slotStatusMeta[status].icon}</span>{slotStatusMeta[status].label}</span>
                    <span className="vendor-slot-loc"><PinIcon />{location.name}</span>
                    <span className="vendor-slot-time"><ClockIcon />{slotNames[slot.id]} {slot.start_time}–{slot.end_time}</span>
                    <span className="vendor-slot-meta">{meta}</span>
                  </>
                );
                const className = `vendor-slot is-${status}`;
                return href
                  ? <Link className={className} href={href} key={`${location.id}-${slot.id}`} aria-label={label}>{body}</Link>
                  : <div className={className} key={`${location.id}-${slot.id}`} role="group" aria-label={label}>{body}</div>;
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
