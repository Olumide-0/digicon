// Sign-in sessions (server only), stored in the PostgreSQL sessions table.
// The httpOnly cookie holds a long random token; the database keeps only its SHA-256 hash, the
// account and the expiry. Signing out (or an admin removing someone) deletes the row, so that
// browser is signed out at once — the cookie alone is worthless.
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { query, queryOne } from "@/lib/db";

const COOKIE = "digicon_session";
const DAY = 24 * 60 * 60;

const hashToken = (token) => createHash("sha256").update(token).digest("hex");
// Tokens are 43 base64url characters; anything else (e.g. an old-style cookie) is ignored.
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

async function cookieToken() {
  const token = (await cookies()).get(COOKIE)?.value;
  return token && TOKEN_RE.test(token) ? token : null;
}

// remember = true keeps the user signed in for 30 days; otherwise until the browser closes (max 1 day).
export async function createSession(userId, remember = false) {
  const maxAge = remember ? 30 * DAY : DAY;
  const token = randomBytes(32).toString("base64url");
  await query("INSERT INTO sessions (token_hash, user_id, remember, expires_at) VALUES ($1, $2, $3, $4)", [
    hashToken(token),
    userId,
    remember,
    new Date(Date.now() + maxAge * 1000),
  ]);
  // Tidy up: expired sessions are no use to anyone.
  await query("DELETE FROM sessions WHERE expires_at < now()");
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    ...(remember && { maxAge }),
  });
}

// { userId, expiresAt } for the signed-in browser, or null.
export async function getSession() {
  const token = await cookieToken();
  if (!token) return null;
  const row = await queryOne("SELECT user_id, expires_at FROM sessions WHERE token_hash = $1 AND expires_at > now()", [hashToken(token)]);
  return row ? { userId: row.user_id, expiresAt: row.expires_at.getTime() } : null;
}

// Hash of this browser's session, to keep it when signing out everywhere else.
export async function currentSessionHash() {
  const token = await cookieToken();
  return token ? hashToken(token) : null;
}

export async function deleteSession() {
  const token = await cookieToken();
  if (token) await query("DELETE FROM sessions WHERE token_hash = $1", [hashToken(token)]);
  (await cookies()).delete(COOKIE);
}

// Signs an account out on every device (password reset, removed from the team, …).
export async function deleteAllSessions(userId) {
  await query("DELETE FROM sessions WHERE user_id = $1", [userId]);
}
