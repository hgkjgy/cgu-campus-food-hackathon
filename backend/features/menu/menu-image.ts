import { MenuImportError } from "./menu-imports";

const maxImageBytes = 5_242_880;
// 限制 multipart 包裝大小，避免 formData() 先讀取無上限的請求。
const maxRequestBytes = maxImageBytes + 64 * 1024;
const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

type ImageMime = "image/jpeg" | "image/png" | "image/webp";

export type MenuImage = { mime: ImageMime; bytes: Buffer };

function detectMime(bytes: Buffer): ImageMime | null {
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 33 && bytes.subarray(0, 8).equals(pngSignature) && bytes.toString("ascii", 12, 16) === "IHDR") {
    return "image/png";
  }
  if (bytes.length >= 20 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") {
    const chunkType = bytes.toString("ascii", 12, 16);
    if (["VP8 ", "VP8L", "VP8X"].includes(chunkType)) return "image/webp";
  }
  return null;
}

function oversizedImage() {
  return new MenuImportError(413, "FILE_TOO_LARGE", "菜單照片不得超過 5 MiB。");
}

export async function readMenuImage(request: Request): Promise<MenuImage> {
  const contentType = request.headers.get("content-type");
  if (!request.body || !contentType || !/^multipart\/form-data\s*;/i.test(contentType)) {
    throw new MenuImportError(400, "VALIDATION_ERROR", "請以 multipart/form-data 上傳一張菜單照片。");
  }

  let received = 0;
  const limitedBody = request.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      received += chunk.byteLength;
      if (received > maxRequestBytes) throw oversizedImage();
      controller.enqueue(chunk);
    },
  }));

  let form: FormData;
  try {
    form = await new Response(limitedBody, { headers: { "content-type": contentType } }).formData();
  } catch {
    if (received > maxRequestBytes) throw oversizedImage();
    throw new MenuImportError(400, "VALIDATION_ERROR", "無法讀取菜單照片的上傳表單。");
  }

  const [file, ...extraImages] = form.getAll("image");
  const fileCount = [...form.values()].filter((value) => typeof value !== "string").length;
  if (!file || typeof file === "string" || extraImages.length > 0 || fileCount !== 1) {
    throw new MenuImportError(400, "VALIDATION_ERROR", "請在 image 欄位上傳一張菜單照片。");
  }
  if (file.size > maxImageBytes) throw oversizedImage();

  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = detectMime(bytes);
  if (!mime) throw new MenuImportError(415, "UNSUPPORTED_IMAGE_TYPE", "菜單照片須為 JPEG、PNG 或 WebP。");
  return { mime, bytes };
}
