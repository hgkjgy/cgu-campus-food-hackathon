// 商品圖片存在 menu_items.photo_url；上傳前先縮小，避免 data URL 過大。
// 縮成最長邊 360px 的 JPEG，控制寫入資料庫的大小。
export async function shrinkImage(file: File, max = 360): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.82);
}
