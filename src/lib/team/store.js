// Team store (server only): custom roles and pending invitations (see permissions.js), backed by the
// PostgreSQL tables team_roles and team_invites (db/migrations/005_team.sql). Team members themselves
// are user accounts with role "admin" plus { teamRoleId, teamStatus, addedToTeamAt, lastLoginAt }.
// Returns the same plain objects as before:
//   role   = { id, name, description, permissions, builtIn, active, createdBy?, createdAt, updatedAt? }
//   invite = { id, email, firstName, lastName, roleId, invitedBy?, tokenHash, expiresAt (ms), createdAt }
import { createHash, randomBytes } from "node:crypto";
import { query, queryOne, transaction } from "@/lib/db";
import { BUILT_IN_ROLES, normalisePermissions, roleOf } from "./permissions";

export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // invitation links last 7 days
const hashToken = (t) => createHash("sha256").update(t).digest("hex");
const iso = (d) => (d instanceof Date ? d.toISOString() : undefined);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuids = (ids) => (Array.isArray(ids) ? ids : [ids]).map(String).filter((x) => UUID_RE.test(x));

// ── Roles: built-in (Super Admin, Admin) + custom ───────────────────────────
export const ROLE_NAME_MAX = 40;
export const ROLE_DESCRIPTION_MAX = 120;

function toRole(r) {
  const role = { id: r.id, name: r.name, description: r.description, permissions: normalisePermissions(r.permissions), builtIn: false, active: r.active, createdAt: iso(r.created_at) };
  if (r.created_by) role.createdBy = r.created_by;
  if (r.updated_at) role.updatedAt = iso(r.updated_at);
  return role;
}

export async function listRoles() {
  return [...BUILT_IN_ROLES, ...(await query("SELECT * FROM team_roles ORDER BY created_at, id")).map(toRole)];
}
export async function findRole(id) {
  return roleOf(id, await listRoles());
}

// Returns { role } or { errors }. Built-in roles can't be changed.
export async function saveRole({ id, name, description, permissions, createdBy }) {
  const n = String(name ?? "").replace(/\s+/g, " ").trim();
  const d = String(description ?? "").replace(/\s+/g, " ").trim();
  const errors = {};
  if (!n) errors.name = "Enter a role name";
  else if (n.length > ROLE_NAME_MAX) errors.name = `Keep the role name under ${ROLE_NAME_MAX} characters`;
  if (d.length > ROLE_DESCRIPTION_MAX) errors.description = `Keep the description under ${ROLE_DESCRIPTION_MAX} characters`;
  const clash = (await listRoles()).find((r) => r.name.toLowerCase() === n.toLowerCase() && r.id !== id);
  if (n && clash) errors.name = `A role called “${clash.name}” already exists`;
  if (Object.keys(errors).length) return { errors };

  const perms = normalisePermissions(permissions);
  if (id) {
    if (!uuids(id).length) return { errors: { form: "That role no longer exists" } };
    const row = await queryOne("UPDATE team_roles SET name = $2, description = $3, permissions = $4, updated_at = now() WHERE id = $1 RETURNING *", [id, n, d, perms]);
    return row ? { role: toRole(row) } : { errors: { form: "That role no longer exists" } };
  }
  const row = await queryOne("INSERT INTO team_roles (name, description, permissions, created_by) VALUES ($1, $2, $3, $4) RETURNING *", [
    n,
    d,
    perms,
    uuids(createdBy)[0] ?? null,
  ]);
  return { role: toRole(row) };
}

// Deactivate / activate a custom role. Returns the role or null.
export async function setRoleActive(id, active) {
  if (!uuids(id).length) return null;
  const row = await queryOne("UPDATE team_roles SET active = $2, updated_at = now() WHERE id = $1 RETURNING *", [id, Boolean(active)]);
  return row ? toRole(row) : null;
}

// Deletes custom roles and cancels their pending invitations.
export async function deleteRoles(ids) {
  const list = uuids(ids);
  if (!list.length) return;
  await transaction(async (db) => {
    await db.query("DELETE FROM team_invites WHERE role_id = ANY($1)", [list]);
    await db.query("DELETE FROM team_roles WHERE id = ANY($1::uuid[])", [list]);
  });
}

// ── Invitations ──────────────────────────────────────────────────────────────
function toInvite(r) {
  const invite = {
    id: r.id,
    email: r.email,
    firstName: r.first_name,
    lastName: r.last_name,
    roleId: r.role_id,
    tokenHash: r.token_hash,
    expiresAt: r.expires_at.getTime(),
    createdAt: iso(r.created_at),
  };
  if (r.invited_by) invite.invitedBy = r.invited_by;
  return invite;
}

// Only the token's hash is stored. A new invite for the same email replaces the old one.
// Returns { invite, token }.
export async function createInvite({ email, firstName, lastName, roleId, invitedBy }) {
  const token = randomBytes(32).toString("base64url");
  const row = await transaction(async (db) => {
    await db.query("DELETE FROM team_invites WHERE email = $1", [email]);
    const { rows } = await db.query(
      `INSERT INTO team_invites (email, first_name, last_name, role_id, invited_by, token_hash, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [email, firstName ?? "", lastName ?? "", String(roleId), uuids(invitedBy)[0] ?? null, hashToken(token), new Date(Date.now() + INVITE_TTL_MS)]
    );
    return rows[0];
  });
  return { invite: toInvite(row), token };
}

export async function listInvites() {
  return (await query("SELECT * FROM team_invites ORDER BY created_at, id")).map(toInvite);
}

// A fresh link for an existing invite. Returns { invite, token } or null.
export async function renewInvite(id) {
  if (!uuids(id).length) return null;
  const token = randomBytes(32).toString("base64url");
  const row = await queryOne("UPDATE team_invites SET token_hash = $2, expires_at = $3 WHERE id = $1 RETURNING *", [id, hashToken(token), new Date(Date.now() + INVITE_TTL_MS)]);
  return row ? { invite: toInvite(row), token } : null;
}

// patch: { roleId?, firstName?, lastName? }
export async function updateInvite(id, patch) {
  if (!uuids(id).length) return null;
  const columns = { roleId: "role_id", firstName: "first_name", lastName: "last_name" };
  const sets = [];
  const values = [id];
  for (const [k, v] of Object.entries(patch ?? {})) {
    if (!columns[k]) throw new Error(`updateInvite: unknown field "${k}"`);
    values.push(String(v ?? ""));
    sets.push(`${columns[k]} = $${values.length}`);
  }
  if (!sets.length) return null;
  const row = await queryOne(`UPDATE team_invites SET ${sets.join(", ")} WHERE id = $1 RETURNING *`, values);
  return row ? toInvite(row) : null;
}

export async function deleteInvite(id) {
  if (!uuids(id).length) return;
  await query("DELETE FROM team_invites WHERE id = $1", [id]);
}

// The still-valid invite for a token, or null.
export async function findInviteByToken(token) {
  if (!token) return null;
  const row = await queryOne("SELECT * FROM team_invites WHERE token_hash = $1 AND expires_at > now()", [hashToken(String(token))]);
  return row ? toInvite(row) : null;
}
