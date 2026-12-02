// Admin profile photos (server only). Stored on Cloudinary when CLOUDINARY_URL is set, otherwise in
// .data/avatars/ (development). Either way they're only ever shown through /api/admin/avatar/<id>,
// which checks the viewer is an admin, so the photo's real address never reaches the browser.
import { readLocalImage, sniffImage, storeImage } from "@/lib/storage";

export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
export const AVATAR_TYPES = { "image/jpeg": "jpg", "image/png": "png" };

// Returns { ext, url? } on success (saved on the user as `avatar`) or { error }.
export async function saveAvatar(userId, file) {
  if (file.size > AVATAR_MAX_BYTES) return { error: "Image must be 5MB or smaller" };
  const buf = Buffer.from(await file.arrayBuffer());
  const ext = sniffImage(buf);
  if (!ext) return { error: "Upload a JPG or PNG image" };
  // One photo per admin: the same name each time, so a new photo replaces the old one.
  const saved = await storeImage(buf, ext, { folder: "avatars", publicId: userId });
  if (saved.error) return saved;
  return saved.url ? { ext, url: saved.url } : { ext };
}

// The photo's bytes for avatar = { ext, url? }, or null.
export async function readAvatar(userId, avatar) {
  if (!avatar) return null;
  if (avatar.url) {
    if (!avatar.url.startsWith("https://res.cloudinary.com/")) return null;
    const res = await fetch(avatar.url, { cache: "no-store" }).catch(() => null);
    return res?.ok ? Buffer.from(await res.arrayBuffer()) : null;
  }
  if (!/^[\w-]+$/.test(userId) || !Object.values(AVATAR_TYPES).includes(avatar.ext)) return null;
  return readLocalImage("avatars", `${userId}.${avatar.ext}`);
}
