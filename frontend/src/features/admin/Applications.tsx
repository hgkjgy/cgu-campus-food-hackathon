"use client";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { type CampusDirectory, resolveLocationName, resolveVendorName } from "./campus-directory";
import { readApplications, readDirectory, periodLabel, type ReviewItem } from "./schedule-data";
import ReviewDialog, { statusLabels } from "./ReviewDialog";

type ListState = { key: string; directory: CampusDirectory; items: ReviewItem[] } | { key: string; error: string };
export default function Applications({ demo }: { demo: boolean }) {
  const [state, setState] = useState<ListState | null>(null);
  const [revision, setRevision] = useState(0);
  const [filter, setFilter] = useState("pending");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<ReviewItem | null>(null);
  const [notice, setNotice] = useState("");
  const returnFocusId = useRef<string | null>(null);
  const statusFilter = useRef<HTMLSelectElement>(null);
  const retryButton = useRef<HTMLButtonElement>(null);
  const key = String(demo) + ":" + revision;
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([readDirectory(demo, controller.signal), readApplications(demo, controller.signal)])
      .then(([directory, items]) => { if (!controller.signal.aborted) setState({ key, directory, items }); })
      .catch(error => { if (!controller.signal.aborted) setState({ key, error: error instanceof Error ? error.message : "無法讀取申請。" }); });
    return () => controller.abort();
  }, [demo, key]);
  useLayoutEffect(() => {
    if (!returnFocusId.current || selected || state?.key !== key) return;
    if ("error" in state) {
      retryButton.current?.focus();
      return;
    }
    const target = document.getElementById(returnFocusId.current) ?? statusFilter.current;
    target?.focus();
    returnFocusId.current = null;
  }, [key, selected, state]);
  if (state?.key !== key) return <p role="status">正在讀取進駐申請…</p>;
  if ("error" in state) return <div className="notice" role="alert"><p>{state.error}</p><button ref={retryButton} className="button" onClick={() => setRevision(n => n + 1)}>重新讀取</button> <Link className="button" href="/login">校方登入</Link></div>;
  const { directory, items } = state;
  const keyword = query.trim().toLocaleLowerCase();
  const rows = items.filter(row => (filter === "all" || row.status === filter) &&
    [row.id, row.vendor_id, resolveVendorName(directory, row), resolveLocationName(directory, row)].some(value => value.toLocaleLowerCase().includes(keyword)));
  return <section className="panel">
    <div className="toolbar">
      <label className="field">申請狀態<select ref={statusFilter} value={filter} onChange={event => setFilter(event.target.value)}>
        {Object.entries(statusLabels).map(([id, label]) => <option value={id} key={id}>{label}</option>)}<option value="all">全部狀態</option>
      </select></label>
      <label className="field search">搜尋申請<input type="search" value={query} placeholder="餐車名稱或申請編號" onChange={event => setQuery(event.target.value)} /></label>
    </div>
    <p className="feedback" role="status">{notice}</p>
    <div className="panel-head"><h2><span className="marked">進駐申請</span></h2><span className="meta" aria-live="polite">{rows.length} 筆</span></div>
    <table className="app-table" aria-label="進駐申請"><thead><tr>{["餐車", "日期與時段", "場地", "狀態", "操作"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>{rows.map(item => {
        const name = resolveVendorName(directory, item);
        const action = item.status === "pending" ? "審核" : "查看";
        return <tr key={item.id}>
          <td><strong>{name}</strong><small>{item.id}</small></td><td>{item.service_date}<small>{periodLabel(item.slot, demo)}</small></td>
          <td>{resolveLocationName(directory, item)}</td><td><span className={"status " + item.status}>{statusLabels[item.status]}</span></td>
          <td><button id={"school-review-" + item.id} className="button small" type="button" aria-label={action + name + "的申請"} onClick={event => {
            returnFocusId.current = event.currentTarget.id;
            setSelected(item);
          }}>{action}</button></td>
        </tr>;
      })}</tbody></table>
    {!rows.length && <p className="empty">沒有符合條件的申請。</p>}
    {selected && <ReviewDialog key={selected.id} item={selected} directory={directory} demo={demo} close={() => setSelected(null)} refreshList={message => {
      setSelected(null); setNotice(message); setRevision(n => n + 1);
    }} />}
  </section>;
}
