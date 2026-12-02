// Category store (server only): main category → subcategory → sub-subcategory, backed by the
// PostgreSQL categories table (db/migrations/002_catalog.sql). The shop's mega menu and the admin
// Category Hub both use it. Tree shape (same as before):
//   [{ id, name, slug, active, createdAt?, updatedAt?, children:
//      [{ id, name, slug, column, createdAt?, children: [{ id, name, slug, createdAt? }] }] }]
import { randomUUID } from "node:crypto";
import { slugify } from "@/data/categories";
import { query, transaction } from "@/lib/db";

const COLUMNS = 3; // the mega menu shows subcategories in 3 columns
export const NAME_MAX = 60;

const iso = (d) => (d instanceof Date ? d.toISOString() : undefined);

function node(row) {
  const n = { id: row.id, name: row.name, slug: row.slug };
  if (row.created_at) n.createdAt = iso(row.created_at);
  return n;
}

export async function getCategoryTree() {
  const rows = await query("SELECT * FROM categories ORDER BY position, created_at NULLS FIRST, name");
  const kids = new Map();
  for (const r of rows) if (r.parent_id) (kids.get(r.parent_id) ?? kids.set(r.parent_id, []).get(r.parent_id)).push(r);
  return rows
    .filter((r) => !r.parent_id)
    .map((top) => ({
      ...node(top),
      active: top.active,
      ...(top.updated_at && { updatedAt: iso(top.updated_at) }),
      children: (kids.get(top.id) ?? []).map((sub) => ({
        ...node(sub),
        column: sub.menu_column ?? 0,
        children: (kids.get(sub.id) ?? []).map(node),
      })),
    }));
}

// Same shape as src/data/categories.js, for the navbar / mega menu. Main categories with
// nothing under them yet are left out of the shop menu.
export function toMenu(tree) {
  return tree
    .filter((c) => c.children.length && c.active !== false) // inactive categories are hidden from the shop menu
    .map((c) => ({
      name: c.name,
      columns: Array.from({ length: COLUMNS }, (_, col) =>
        c.children.filter((s) => (s.column ?? 0) === col).map((s) => ({ title: s.name, items: s.children.map((x) => x.name) }))
      ),
    }));
}

export const countCategories = (tree) => tree.reduce((n, c) => n + 1 + c.children.reduce((m, s) => m + 1 + s.children.length, 0), 0);

const clean = (name) => String(name ?? "").replace(/\s+/g, " ").trim();

// ── Category Hub: create or edit a whole category in one go ──────────────────
// draft: { name, subs: [{ id?, name, subs: [{ id?, name }] }] }. Existing nodes keep their ids
// (so products filed under them stay linked); nodes left out are removed.
// Returns { id, renames: [{ from: [..names], to: [..names] }] } or { error }.
export async function saveCategory(id, draft) {
  const tree = await getCategoryTree();
  const name = clean(draft?.name);
  if (!name) return { error: "Enter a category name." };
  if (name.length > NAME_MAX) return { error: `Keep the category name under ${NAME_MAX} characters.` };
  if (!slugify(name)) return { error: "The category name needs at least one letter or number." };
  if (tree.some((c) => c.id !== id && c.slug === slugify(name))) return { error: `A category called “${name}” already exists.` };

  const subsIn = Array.isArray(draft?.subs) ? draft.subs : [];
  const seenSub = new Set();
  for (const sub of subsIn) {
    const n = clean(sub?.name);
    if (!n || !slugify(n)) return { error: "Every sub-category needs a name." };
    if (n.length > NAME_MAX) return { error: `“${n.slice(0, 20)}…” is too long (max ${NAME_MAX} characters).` };
    if (seenSub.has(slugify(n))) return { error: `Sub-category “${n}” is listed twice.` };
    seenSub.add(slugify(n));
    const seen = new Set();
    for (const x of Array.isArray(sub?.subs) ? sub.subs : []) {
      const m = clean(x?.name);
      if (!m || !slugify(m)) return { error: `Every sub-subcategory under “${n}” needs a name.` };
      if (m.length > NAME_MAX) return { error: `“${m.slice(0, 20)}…” is too long (max ${NAME_MAX} characters).` };
      if (seen.has(slugify(m))) return { error: `“${m}” is listed twice under “${n}”.` };
      seen.add(slugify(m));
    }
  }

  const existing = id ? tree.find((c) => c.id === id) : null;
  if (id && !existing) return { error: "That category no longer exists." };
  const now = new Date().toISOString();
  const renames = [];
  if (existing && existing.name !== name) renames.push({ from: [existing.name], to: [name] });

  const load = Array(COLUMNS).fill(0);
  const children = subsIn.map((sub) => {
    const subName = clean(sub.name);
    const old = existing?.children.find((c) => c.id === sub.id);
    if (old && old.name !== subName) renames.push({ from: [existing.name, old.name], to: [name, subName] });
    const kids = (sub.subs ?? []).map((x) => {
      const xName = clean(x.name);
      const oldX = old?.children.find((c) => c.id === x.id);
      if (oldX && oldX.name !== xName) renames.push({ from: [existing.name, old.name, oldX.name], to: [name, subName, xName] });
      return { id: oldX?.id ?? randomUUID(), name: xName, slug: slugify(xName), createdAt: oldX ? oldX.createdAt : now };
    });
    // New sub-categories go into the menu column with the fewest links.
    const column = old?.column ?? load.indexOf(Math.min(...load));
    load[column] += 1 + kids.length;
    return { id: old?.id ?? randomUUID(), name: subName, slug: slugify(subName), column, createdAt: old ? old.createdAt : now, children: kids };
  });

  const topId = existing?.id ?? randomUUID();
  await transaction(async (db) => {
    if (existing) {
      await db.query("UPDATE categories SET name = $2, slug = $3, updated_at = now() WHERE id = $1", [topId, name, slugify(name)]);
      // Rewrite everything under it (same ids for nodes that were kept), so renames/reorders can't clash.
      await db.query("DELETE FROM categories WHERE parent_id = $1", [topId]);
    } else {
      const { rows } = await db.query("SELECT COALESCE(max(position), -1) + 1 AS p FROM categories WHERE parent_id IS NULL");
      await db.query("INSERT INTO categories (id, name, slug, position, active, created_at) VALUES ($1, $2, $3, $4, true, now())", [topId, name, slugify(name), rows[0].p]);
    }
    const insert = (n, parent, position, column = null) =>
      db.query("INSERT INTO categories (id, parent_id, name, slug, position, menu_column, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)", [n.id, parent, n.name, n.slug, position, column, n.createdAt ?? null]);
    for (const [i, sub] of children.entries()) {
      await insert(sub, topId, i, sub.column);
      for (const [j, x] of sub.children.entries()) await insert(x, sub.id, j);
    }
  });
  return { id: topId, renames };
}

// Returns the number deleted (everything under them goes too).
export async function deleteCategories(ids) {
  return (await query("DELETE FROM categories WHERE id = ANY($1::uuid[]) AND parent_id IS NULL RETURNING id", [validIds(ids)])).length;
}

export async function setCategoriesActive(ids, active) {
  return (await query("UPDATE categories SET active = $2, updated_at = now() WHERE id = ANY($1::uuid[]) AND parent_id IS NULL AND active <> $2 RETURNING id", [validIds(ids), Boolean(active)])).length;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validIds = (ids) => (Array.isArray(ids) ? ids : []).filter((x) => UUID_RE.test(String(x)));
