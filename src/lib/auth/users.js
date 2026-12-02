// User store (server only), backed by PostgreSQL: tables users and password_reset_tokens
// (db/migrations/001_users_and_sessions.sql). The rest of the app only uses the functions
// exported here, and gets plain objects in the same camelCase shape as before:
//   { id, firstName, lastName, phone, email, passwordHash, address, customerStatus, role, teamRoleId,
//     teamStatus, permissions, addedToTeamAt, profileCompletedAt, avatar, createdAt, updatedAt,
//     lastLoginAt, passwordChangedAt }
// Empty fields are left out (undefined), and dates are ISO strings.
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { query, queryOne, transaction, UNIQUE_VIOLATION } from "@/lib/db";

const scryptAsync = promisify(scrypt);

async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const key = await scryptAsync(password, salt, 64);
  return `${salt}:${key.toString("hex")}`;
}

export async function verifyPassword(password, stored) {
  if (!stored) return false;
  const [salt, keyHex] = stored.split(":");
  const key = await scryptAsync(password, salt, 64);
  const expected = Buffer.from(keyHex, "hex");
  return expected.length === key.length && timingSafeEqual(expected, key);
}

const normalizeEmail = (email) => String(email ?? "").trim().toLowerCase();

// JS field -> column. Only these fields can be saved.
const COLUMNS = {
  firstName: "first_name",
  lastName: "last_name",
  phone: "phone",
  email: "email",
  address: "address",
  customerStatus: "customer_status",
  role: "role",
  teamRoleId: "team_role_id",
  teamStatus: "team_status",
  permissions: "permissions",
  addedToTeamAt: "added_to_team_at",
  profileCompletedAt: "profile_completed_at",
  avatar: "avatar",
  lastLoginAt: "last_login_at",
};
const READ = { ...COLUMNS, id: "id", passwordHash: "password_hash", createdAt: "created_at", updatedAt: "updated_at", passwordChangedAt: "password_changed_at" };
const SELECT = `SELECT ${Object.entries(READ).map(([k, c]) => `${c} AS "${k}"`).join(", ")} FROM users`;

function toUser(row) {
  if (!row) return null;
  const user = {};
  for (const [k, v] of Object.entries(row)) {
    if (v === null) continue;
    user[k] = v instanceof Date ? v.toISOString() : v;
  }
  return user;
}

export async function findUserByEmail(email) {
  return toUser(await queryOne(`${SELECT} WHERE email = $1`, [normalizeEmail(email)]));
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function findUserById(id) {
  if (!UUID_RE.test(String(id ?? ""))) return null; // not a real id (e.g. typed into a URL)
  return toUser(await queryOne(`${SELECT} WHERE id = $1`, [id]));
}

// Returns the new user, or null if the email is already registered.
export async function createUser({ firstName, lastName, phone, email, password }) {
  try {
    const row = await queryOne(
      `INSERT INTO users (first_name, last_name, phone, email, password_hash)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [String(firstName ?? "").trim(), String(lastName ?? "").trim(), String(phone ?? "").trim(), normalizeEmail(email), await hashPassword(password)]
    );
    return findUserById(row.id);
  } catch (err) {
    if (err.code === UNIQUE_VIOLATION) return null;
    throw err;
  }
}

// ── Password reset ────────────────────────────────────────────────────────────
// A random token is emailed to the user; only its SHA-256 hash is stored, so a leaked database
// can't be used to reset passwords. Tokens are single-use and expire after RESET_TTL_MS.
export const RESET_TTL_MS = 30 * 60 * 1000;
const hashToken = (token) => createHash("sha256").update(String(token)).digest("hex");

// Returns the raw token to email, or null if no account uses this email.
export async function createPasswordResetToken(email) {
  const user = await queryOne("SELECT id FROM users WHERE email = $1", [normalizeEmail(email)]);
  if (!user) return null;
  const token = randomBytes(32).toString("base64url");
  await transaction(async (db) => {
    // Only the newest link works.
    await db.query("DELETE FROM password_reset_tokens WHERE user_id = $1 OR expires_at < now()", [user.id]);
    await db.query("INSERT INTO password_reset_tokens (token_hash, user_id, expires_at) VALUES ($1, $2, $3)", [
      hashToken(token),
      user.id,
      new Date(Date.now() + RESET_TTL_MS),
    ]);
  });
  return token;
}

// The user a still-valid token belongs to, or null.
export async function findUserByResetToken(token) {
  if (!token) return null;
  const row = await queryOne("SELECT user_id FROM password_reset_tokens WHERE token_hash = $1 AND expires_at > now()", [hashToken(token)]);
  return row ? findUserById(row.user_id) : null;
}

// Sets the new password, uses up the token and signs the account out everywhere.
// Returns false if the token is invalid/expired.
export async function resetPasswordWithToken(token, newPassword) {
  if (!token) return false;
  const passwordHash = await hashPassword(newPassword);
  return transaction(async (db) => {
    const { rows } = await db.query("DELETE FROM password_reset_tokens WHERE token_hash = $1 AND expires_at > now() RETURNING user_id", [hashToken(token)]);
    if (!rows.length) return false;
    const userId = rows[0].user_id;
    await db.query("UPDATE users SET password_hash = $2, password_changed_at = now(), updated_at = now() WHERE id = $1", [userId, passwordHash]);
    await db.query("DELETE FROM password_reset_tokens WHERE user_id = $1", [userId]);
    await db.query("DELETE FROM sessions WHERE user_id = $1", [userId]);
    return true;
  });
}

// ── Account updates ───────────────────────────────────────────────────────────
// patch: any fields from COLUMNS. A field set to undefined/null is cleared.
// Returns the updated user, null if not found, or { error: "email_taken" }.
export async function updateUser(id, patch) {
  if (!UUID_RE.test(String(id ?? ""))) return null;
  const sets = [];
  const values = [id];
  for (const [key, value] of Object.entries(patch ?? {})) {
    const column = COLUMNS[key];
    if (!column) throw new Error(`updateUser: unknown field "${key}"`);
    let v = value ?? null;
    if (key === "email") v = normalizeEmail(v);
    if ((key === "firstName" || key === "lastName" || key === "phone") && v === null) v = "";
    values.push(v);
    sets.push(`${column} = $${values.length}`);
  }
  try {
    const row = await queryOne(`UPDATE users SET ${[...sets, "updated_at = now()"].join(", ")} WHERE id = $1 RETURNING id`, values);
    return row ? findUserById(id) : null;
  } catch (err) {
    if (err.code === UNIQUE_VIOLATION) return { error: "email_taken" };
    throw err;
  }
}

// Changes the password. keepSessionHash (from currentSessionHash() in session.js): the browser making
// the change stays signed in; every other session for this account is signed out.
export async function setPassword(id, newPassword, { keepSessionHash } = {}) {
  if (!UUID_RE.test(String(id ?? ""))) return false;
  const passwordHash = await hashPassword(newPassword);
  return transaction(async (db) => {
    const { rowCount } = await db.query("UPDATE users SET password_hash = $2, password_changed_at = now(), updated_at = now() WHERE id = $1", [id, passwordHash]);
    if (!rowCount) return false;
    await db.query("DELETE FROM sessions WHERE user_id = $1 AND token_hash IS DISTINCT FROM $2", [id, keepSessionHash ?? null]);
    return true;
  });
}

// Every account (admin), oldest first. Never send passwordHash to the browser.
export async function listUsers() {
  return (await query(`${SELECT} ORDER BY created_at, id`)).map(toUser);
}
