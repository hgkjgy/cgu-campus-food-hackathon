"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import type { MenuItem } from "../../../../contract";
import { saveMenuItem } from "../../services/menu-items";
import "./vendor-products.css";

type Product = Pick<MenuItem, "id" | "name" | "unit_price">;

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
  const [preview, setPreview] = useState<{ name: string; url: string } | null>(null);
  const [photoError, setPhotoError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const saveRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    const url = preview?.url;
    if (url) return () => URL.revokeObjectURL(url);
  }, [preview]);

  useEffect(() => () => saveRequest.current?.abort(), []);

  function openEditor(item: Product | null) {
    setEditing(item);
    setName(item?.name ?? "");
    setPrice(item ? String(item.unit_price) : "");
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
    if (!/^\d+$/.test(trimmedPrice) || !Number.isSafeInteger(unitPrice) || unitPrice <= 0) {
      setFormError("請輸入大於 0 的整數價格。");
      return;
    }

    const controller = new AbortController();
    saveRequest.current = controller;
    setSaving(true);
    setFormError("");
    try {
      const item = await saveMenuItem({ name: trimmedName, unit_price: unitPrice }, editing?.id, controller.signal);
      if (controller.signal.aborted) return;
      setItems(current => editing
        ? current.map(previous => previous.id === item.id ? item : previous)
        : [...current, item]);
      setNotice(editing ? `已更新商品「${item.name}」。` : `已新增商品「${item.name}」。`);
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
    setPreview({ name: file.name, url: URL.createObjectURL(file) });
  }

  function clearPhoto() {
    setPhotoError("");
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
                <span className="vendor-demo-menu-icon" aria-hidden="true">餐</span>
                <span><strong>{item.name}</strong><small>NT$ {amountFormat.format(item.unit_price)}</small></span>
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
        <p>可以先預覽照片。辨識與正式上架功能尚待串接。</p>
        <input ref={fileInput} type="file" accept={imageTypes.join(",")} onChange={selectPhoto} hidden />
        <button className="btn btn-primary" type="button" onClick={() => fileInput.current?.click()}>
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
              <button className="btn btn-outline btn-sm" type="button" onClick={clearPhoto}>移除圖片</button>
              <button className="btn btn-outline btn-sm" type="button" aria-haspopup="dialog" onClick={() => openEditor(null)}>
                改用手動新增
              </button>
            </div>
          </>
        )}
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
