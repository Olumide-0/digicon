// Product photos uploaded in the admin (server only). Stored on Cloudinary when CLOUDINARY_URL is
// set; otherwise in .data/product-images/ and served by /api/product-images/<file> (development).
import { isOwnCloudinaryUrl, readLocalImage, sniffImage, storeImage } from "@/lib/storage";

export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const LOCAL_URL_RE = /^\/api\/product-images\/[0-9a-f-]{36}\.(png|jpg)$/;

// A photo address the product form may use: one this site uploaded (locally or to its Cloudinary).
export const isUploadedImageUrl = (url) => LOCAL_URL_RE.test(String(url)) || isOwnCloudinaryUrl(url, "products");

// Returns { url } or { error }.
export async function saveProductImage(file) {
  if (!file || typeof file !== "object" || !file.size) return { error: "Choose an image." };
  if (file.size > IMAGE_MAX_BYTES) return { error: `${file.name || "Image"} is over 5MB.` };
  const buf = Buffer.from(await file.arrayBuffer());
  const ext = sniffImage(buf);
  if (!ext) return { error: `${file.name || "That file"} isn't a JPG or PNG.` };
  const saved = await storeImage(buf, ext, { folder: "products" });
  if (saved.error) return saved;
  return { url: saved.url ?? `/api/product-images/${saved.localName}` };
}

export async function readProductImage(name) {
  return readLocalImage("products", name);
}
