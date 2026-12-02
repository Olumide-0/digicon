// Image file storage (server only).
//
// With CLOUDINARY_URL set (copy it from Cloudinary → Settings → API Keys; it looks like
// cloudinary://<api_key>:<api_secret>@<cloud_name>), uploads go to Cloudinary and are served from
// its image network. Without it, files are saved in .data/ on this computer (development only —
// that folder doesn't survive on Vercel).
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

// CLOUDINARY_API_URL is only for automated tests against a stand-in server; leave it unset.
const API = process.env.CLOUDINARY_API_URL || "https://api.cloudinary.com";

export function cloudinary() {
  const raw = process.env.CLOUDINARY_URL?.trim();
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "cloudinary:" || !u.username || !u.password || !u.hostname) return null;
    return { apiKey: decodeURIComponent(u.username), apiSecret: decodeURIComponent(u.password), cloud: u.hostname };
  } catch {
    return null;
  }
}

// Check the real file contents, not just the name/type the browser sent.
export function sniffImage(buf) {
  if (buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "png";
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  return null;
}

// Cloudinary signs requests with SHA-1 of the sorted parameters + the API secret.
function sign(params, secret) {
  const base = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1").update(base + secret).digest("hex");
}

// Uploads an image. folder: "products" | "avatars"; publicId: the file's name in that folder
// (same name = replaced). Returns the https URL, or throws.
async function uploadToCloudinary(cfg, buf, ext, folder, publicId) {
  const params = { folder: `digicon/${folder}`, overwrite: "true", invalidate: "true", public_id: publicId, timestamp: Math.floor(Date.now() / 1000) };
  const form = new FormData();
  for (const [k, v] of Object.entries(params)) form.append(k, String(v));
  form.append("api_key", cfg.apiKey);
  form.append("signature", sign(params, cfg.apiSecret));
  form.append("file", new Blob([buf], { type: ext === "png" ? "image/png" : "image/jpeg" }), `${publicId}.${ext}`);
  const res = await fetch(`${API}/v1_1/${encodeURIComponent(cfg.cloud)}/image/upload`, { method: "POST", body: form });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.secure_url) throw new Error(body.error?.message || `Cloudinary upload failed (${res.status})`);
  return body.secure_url;
}

// Saves an image and returns { url } (Cloudinary) or { localName } (development fallback), or { error }.
export async function storeImage(buf, ext, { folder, publicId = randomUUID() }) {
  const cfg = cloudinary();
  if (cfg) {
    try {
      return { url: await uploadToCloudinary(cfg, buf, ext, folder, publicId) };
    } catch (err) {
      console.error(`[storage] ${err.message}`);
      return { error: "The photo couldn't be uploaded. Please try again." };
    }
  }
  const dir = path.join(process.cwd(), ".data", folder === "products" ? "product-images" : folder);
  await mkdir(dir, { recursive: true });
  const localName = `${publicId}.${ext}`;
  await writeFile(path.join(dir, localName), buf);
  return { localName };
}

export async function readLocalImage(folder, name) {
  if (!/^[\w-]+\.(png|jpg)$/.test(name)) return null;
  try {
    return await readFile(path.join(process.cwd(), ".data", folder === "products" ? "product-images" : folder, name));
  } catch {
    return null;
  }
}

// True for images this site uploaded to its own Cloudinary account (used to validate product forms).
export function isOwnCloudinaryUrl(url, folder) {
  const cfg = cloudinary();
  if (!cfg || typeof url !== "string") return false;
  const prefix = `https://res.cloudinary.com/${cfg.cloud}/image/upload/`;
  return url.startsWith(prefix) && new RegExp(`/digicon/${folder}/[0-9a-f-]{36}\\.(png|jpg)$`).test(url);
}
