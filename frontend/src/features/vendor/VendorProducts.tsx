"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import type { MenuItem } from "../../../../contract";
import { saveMenuItem } from "../../services/menu-items";
import { fetchOwnMenuItems, publishMenuImport, recognizeMenu } from "../../services/menu-imports";
import { shrinkImage } from "./menu-photos";
import "./vendor-products.css";

type Product = Pick<MenuItem, "id" | "name" | "unit_price" | "description" | "photo_url">;
type DraftRow = { key: number; name: string; price: string; warnings: string[] };

const validPrice = (value: string) => /^\d+$/.test(value.trim()) && Number.isSafeInteger(Number(value)) && Number(value) > 0;

const imageTypes = ["image/jpeg", "image/png", "image/webp"];
const maxImageBytes = 5 * 1024 * 1024;
const amountFormat = new Intl.NumberFormat("zh-TW");

export function VendorProducts({ initialItems }: { initialItems: Product[] }) {
  const [items, setItems] = useState(initialItems);
  const [editing, setEditing] = useState<Product | null>(null);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState<{ name: string; url: string; file: File } | null>(null);
  const [draft, setDraft] = useState<{ id: string; rows: DraftRow[] } | null>(null);
  const [importBusy, setImportBusy] = useState<"" | "recognizing" | "publishing">("");
  const [importError, setImportError] = useState("");
  const [recognizeFailed, setRecognizeFailed] = useState(false);
  const [showRowErrors, setShowRowErrors] = useState(false);
  const rowKey = useRef(0);
  const importRequest = useRef<AbortController | null>(null);
  const [photoError, setPhotoError] = useState("");
  const [itemPhoto, setItemPhoto] = useState<string | undefined>();
  const [note, setNote] = useState("");
  const [itemPhotoError, setItemPhotoError] = useState("");
  const itemPhotoInput = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const saveRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    const url = preview?.url;
    if (url) return () => URL.revokeObjectURL(url);
  }, [preview]);

  useEffect(() => () => { saveRequest.current?.abort(); importRequest.current?.abort(); }, []);

  function resetImport() {
    setDraft(null);
    setImportError("");
    setRecognizeFailed(false);
    setShowRowErrors(false);
  }

  async function recognize() {
    if (!preview || importRequest.current) return;
    const controller = new AbortController();
    importRequest.current = controller;
    setImportBusy("recognizing");
    resetImport();
    setNotice("");
    try {
      const result = await recognizeMenu(preview.file, controller.signal);
      if (controller.signal.aborted) return;
      setDraft({
        id: result.id,
        rows: result.draft_items.map(item => ({
          key: ++rowKey.current,
          name: item.name,
          price: item.unit_price === null ? "" : String(item.unit_price),
          warnings: item.warnings,
        })),
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      setRecognizeFailed(true);
      setImportError(error instanceof Error ? error.message : "菜單辨識失敗，請重試或改用手動新增。");
    } finally {
      importRequest.current = null;
      if (!controller.signal.aborted) setImportBusy("");
    }
  }

  function updateRow(key: number, patch: Partial<DraftRow>) {
    setDraft(current => current && { ...current, rows: current.rows.map(row => row.key === key ? { ...row, ...patch } : row) });
  }

  async function publish() {
    if (!draft || importRequest.current) return;
    if (draft.rows.length === 0 || draft.rows.some(row => !row.name.trim() || !validPrice(row.price))) {
      setShowRowErrors(true);
      setImportError(draft.rows.length === 0 ? "請至少保留一項商品。" : "每一列都需要餐點名稱與大於 0 的整數價格。");
      return;
    }
    const controller = new AbortController();
    importRequest.current = controller;
    setImportBusy("publishing");
    setImportError("");
    try {
      const count = draft.rows.length;
      await publishMenuImport(draft.id, draft.rows.map(row => ({ name: row.name.trim(), unit_price: Number(row.price.trim()) })), controller.signal);
      if (controller.signal.aborted) return;
      setDraft(null);
      setShowRowErrors(false);
      setPreview(null);
      setNotice(`已上架 ${count} 項商品。`);
      try {
        const latest = await fetchOwnMenuItems(controller.signal);
        if (!controller.signal.aborted) setItems(latest);
      } catch (error) {
        if (!controller.signal.aborted) setNotice(error instanceof Error ? error.message : "商品已上架，請重新整理查看。");
      }
    } catch (error) {
      if (!controller.signal.aborted) setImportError(error instanceof Error ? error.message : "目前無法上架，請稍後再試。");
    } finally {
      importRequest.current = null;
      if (!controller.signal.aborted) setImportBusy("");
    }
  }

  function openEditor(item: Product | null) {
    setEditing(item);
    setName(item?.name ?? "");
    setPrice(item ? String(item.unit_price) : "");
    setItemPhoto(item?.photo_url ?? undefined);
    setNote(item?.description ?? "");
    setItemPhotoError("");
    setFormError("");
    setNotice("");
    dialog.current?.showModal();
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saveRequest.current) return;
    const trimmedName = name.trim();
    const trimmedPrice = price.trim();
    const unitPrice = Number(trimmedPrice);

    if (!trimmedName) {
      setFormError("請輸入餐點名稱。");
      return;
    }
    if (!editing && !itemPhoto) {
      setFormError("請上傳餐點圖片。");
      return;
    }
    if (!/^\d+$/.test(trimmedPrice) || !Number.isSafeInteger(unitPrice) || unitPrice <= 0) {
      setFormError("請輸入大於 0 的整數價格。");
      return;
    }

    const controller = new AbortController();
    saveRequest.current = controller;
    setSaving(true);
    setFormError("");
    try {
      // 圖片沒換就不重送，避免每次編輯都上傳整張 data URL
      const photoChanged = itemPhoto !== (editing?.photo_url ?? undefined);
      const item = await saveMenuItem({
        name: trimmedName,
        unit_price: unitPrice,
        description: note.trim() || null,
        ...(photoChanged ? { photo_url: itemPhoto ?? null } : {}),
      }, editing?.id, controller.signal);
      if (controller.signal.aborted) return;
      setItems(current => editing
        ? current.map(previous => previous.id === item.id ? item : previous)
        : [...current, item]);
      setNotice(`${editing ? "已更新" : "已新增"}商品「${item.name}」。`);
      dialog.current?.close();
    } catch (error) {
      if (!controller.signal.aborted) {
        setFormError(error instanceof Error ? error.message : "目前無法儲存商品，請稍後再試。");
      }
    } finally {
      saveRequest.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  function selectPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;

    if (!imageTypes.includes(file.type) || file.size === 0 || file.size > maxImageBytes) {
      setPhotoError("請選擇 5 MiB 以內的 JPEG、PNG 或 WebP 圖片。");
      return;
    }

    setPhotoError("");
    resetImport();
    setPreview({ name: file.name, url: URL.createObjectURL(file), file });
  }

  async function selectItemPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!imageTypes.includes(file.type) || file.size === 0 || file.size > maxImageBytes) {
      setItemPhotoError("請選擇 5 MiB 以內的 JPEG、PNG 或 WebP 圖片。");
      return;
    }
    try {
      setItemPhoto(await shrinkImage(file));
      setItemPhotoError("");
    } catch {
      setItemPhotoError("無法讀取這張圖片，請換一張再試。");
    }
  }

  function clearPhoto() {
    setPhotoError("");
    resetImport();
    setPreview(null);
  }

  return (
    <section className="vendor-product-demo-grid" aria-label="商品與菜單">
      <article className="vendor-dashboard-card">
        <div className="vendor-dashboard-card-head">
          <h2>商品清單</h2>
          <button className="btn btn-primary btn-sm" type="button" aria-haspopup="dialog" onClick={() => openEditor(null)}>
            新增商品
          </button>
        </div>
        {notice && <p className="vendor-success" role="status">{notice}</p>}
        {items.length === 0 ? (
          <p className="page-lead">目前沒有商品。</p>
        ) : (
          <div className="vendor-demo-menu-list">
            {items.map(item => (
              <div key={item.id}>
                <ProductThumb photo={item.photo_url ?? undefined} />
                <span>
                  <strong>{item.name}</strong>
                  <small>NT$ {amountFormat.format(item.unit_price)}</small>
                  {item.description && <small className="vendor-product-note">{item.description}</small>}
                </span>
                <button
                  className="btn btn-outline btn-sm"
                  type="button"
                  aria-label={`編輯 ${item.name}`}
                  aria-haspopup="dialog"
                  onClick={() => openEditor(item)}
                >
                  編輯
                </button>
              </div>
            ))}
          </div>
        )}
      </article>

      <article className="vendor-dashboard-card vendor-import-demo">
        <h2>菜單辨識</h2>
        <p>選擇或拍攝一張菜單，辨識後確認內容再上架。確認前學生不會看到草稿。</p>
        <input ref={fileInput} type="file" accept={imageTypes.join(",")} onChange={selectPhoto} hidden />
        <button className="btn btn-outline" type="button" disabled={importBusy !== ""} onClick={() => fileInput.current?.click()}>
          {preview ? "更換菜單圖片" : "選擇菜單圖片"}
        </button>
        <small>單張 JPEG、PNG 或 WebP，上限 5 MiB。</small>
        {photoError && <p className="vendor-form-error" role="alert">{photoError}</p>}
        {preview && (
          <>
            <figure className="vendor-product-preview">
              <Image src={preview.url} width={640} height={360} alt="已選擇的菜單圖片" unoptimized />
              <figcaption>{preview.name}</figcaption>
            </figure>
            <div className="vendor-product-photo-actions">
              <button className="btn btn-primary btn-sm" type="button" disabled={importBusy !== ""} onClick={() => void recognize()}>
                {importBusy === "recognizing" ? "辨識中…" : recognizeFailed ? "重試辨識" : draft ? "重新辨識" : "辨識菜單"}
              </button>
              <button className="btn btn-outline btn-sm" type="button" disabled={importBusy !== ""} onClick={clearPhoto}>移除圖片</button>
              <button className="btn btn-outline btn-sm" type="button" aria-haspopup="dialog" onClick={() => openEditor(null)}>
                改用手動新增
              </button>
            </div>
          </>
        )}
        {importBusy === "recognizing" && <p role="status">正在辨識菜單，請稍候…</p>}
        {draft && (
          <div className="vendor-import-draft">
            <h3>待確認草稿</h3>
            {draft.rows.map(row => {
              const nameBad = showRowErrors && !row.name.trim();
              const priceBad = showRowErrors && !validPrice(row.price);
              return (
                <div className="vendor-import-row" key={row.key}>
                  <input aria-label="餐點名稱" placeholder="餐點名稱" value={row.name} aria-invalid={nameBad}
                    disabled={importBusy !== ""} onChange={event => updateRow(row.key, { name: event.target.value })} />
                  <input aria-label="單價" placeholder="單價" inputMode="numeric" value={row.price} aria-invalid={priceBad}
                    disabled={importBusy !== ""} onChange={event => updateRow(row.key, { price: event.target.value })} />
                  <button className="btn btn-outline btn-sm" type="button" disabled={importBusy !== ""}
                    aria-label={`移除 ${row.name || "這一列"}`}
                    onClick={() => setDraft(current => current && { ...current, rows: current.rows.filter(other => other.key !== row.key) })}>移除</button>
                  {(row.warnings.length > 0 || (!row.price.trim() && !showRowErrors)) && (
                    <small>{row.warnings.length > 0 ? row.warnings.join(" ") : "價格未辨識，請補上。"}</small>
                  )}
                  {(nameBad || priceBad) && <small className="vendor-form-error">{nameBad ? "請輸入餐點名稱。" : "請輸入大於 0 的整數價格。"}</small>}
                </div>
              );
            })}
            <div className="vendor-product-photo-actions">
              <button className="btn btn-outline btn-sm" type="button" disabled={importBusy !== ""}
                onClick={() => setDraft(current => current && { ...current, rows: [...current.rows, { key: ++rowKey.current, name: "", price: "", warnings: [] }] })}>補一列</button>
              <button className="btn btn-primary btn-sm" type="button" disabled={importBusy !== ""} onClick={() => void publish()}>
                {importBusy === "publishing" ? "上架中…" : "確認上架"}
              </button>
            </div>
          </div>
        )}
        {importError && <p className="vendor-form-error" role="alert">{importError}</p>}
      </article>

      <dialog
        ref={dialog}
        className="vendor-modal vendor-product-editor"
        aria-labelledby="vendor-product-editor-title"
        onCancel={event => { if (saveRequest.current) event.preventDefault(); }}
      >
        <button className="vendor-modal-close" type="button" aria-label="關閉" disabled={saving}
          onClick={() => dialog.current?.close()}>×</button>
        <h2 id="vendor-product-editor-title">{editing ? "編輯商品" : "新增商品"}</h2>
        <form onSubmit={saveProduct}>
          <label>餐點名稱<input value={name} disabled={saving} onChange={event => setName(event.target.value)} /></label>
          <label>價格（新臺幣）<input inputMode="numeric" value={price} disabled={saving} onChange={event => setPrice(event.target.value)} /></label>
          <div className="vendor-product-photo-field">
            <span>餐點圖片{editing ? "" : "（必填）"}</span>
            <div>
              <ProductThumb photo={itemPhoto} />
              <input ref={itemPhotoInput} type="file" accept={imageTypes.join(",")} onChange={selectItemPhoto} hidden />
              <button className="btn btn-outline btn-sm" type="button" disabled={saving} onClick={() => itemPhotoInput.current?.click()}>
                {itemPhoto ? "更換圖片" : "上傳圖片"}
              </button>
            </div>
            {itemPhotoError && <p className="vendor-form-error" role="alert">{itemPhotoError}</p>}
          </div>
          <label>備註（選填）<textarea value={note} maxLength={60} rows={2} disabled={saving} placeholder="例如：含蛋、可做小辣" onChange={event => setNote(event.target.value)} /></label>
          {formError && <p className="vendor-form-error" role="alert">{formError}</p>}
          <div className="vendor-modal-actions">
            <button className="btn btn-outline" type="button" disabled={saving} onClick={() => dialog.current?.close()}>取消</button>
            <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? "儲存中…" : "確認"}</button>
          </div>
        </form>
      </dialog>
    </section>
  );
}

function ProductThumb({ photo }: { photo?: string }) {
  return (
    <span className="vendor-demo-menu-icon" aria-hidden="true">
      {photo ? <Image src={photo} alt="" width={42} height={42} unoptimized={photo.startsWith("data:")} /> : "餐"}
    </span>
  );
}
