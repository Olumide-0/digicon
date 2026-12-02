// Product store (server only), backed by PostgreSQL: tables products and stock_history
// (db/migrations/002_catalog.sql). The shop and the admin both read products from here, and get
// the same plain objects as before:
//   record  = { ...details, id, sku, name, status, price, stock?, categoryPath, createdAt, updatedAt? }
//   product = deriveProduct(record) + { sku, categoryPath, status, createdAt, history }
import { connection } from "next/server";
import { deriveProduct } from "@/data/products";
import { slugify } from "@/data/categories";
import { query, transaction } from "@/lib/db";

export const LOW_STOCK = 10; // same limit the shop uses for "N units left"
const HISTORY_MAX = 60; // latest stock movements shown in "View History"

// ── SKUs ─────────────────────────────────────────────────────────────────────
// "iPhone 15 Pro" -> "IP15P", "Pixel 9 Pro Fold" -> "PI9PF", "AirPods Pro 2" -> "AI2P"... first
// word's first two letters, then each later word's number or first letter.
function skuPrefix(name) {
  const words = name.replace(/[–(),&″"]/g, " ").split(/\s+/).filter(Boolean);
  const [first, ...rest] = words;
  const head = first.replace(/[^a-z0-9]/gi, "").slice(0, 2);
  const tail = rest.slice(0, 4).map((w) => (/^\d/.test(w) ? w.replace(/[^0-9]/g, "") : w[0]));
  return (head + tail.join("")).toUpperCase().replace(/[^A-Z0-9]/g, "") || "PRD";
}
function nextSku(name, skus) {
  const prefix = skuPrefix(name);
  const used = skus.filter((s) => s?.startsWith(`${prefix}-`)).map((s) => Number(s.split("-").pop()) || 0);
  return `${prefix}-${String(Math.max(0, ...used) + 1).padStart(3, "0")}`;
}

// ── Rows <-> records ─────────────────────────────────────────────────────────
const CORE = ["id", "sku", "name", "status", "price", "stock", "categoryPath", "createdAt", "updatedAt", "history"];
const iso = (d) => (d instanceof Date ? d.toISOString() : d ?? undefined);

function toRecord(row) {
  const r = {
    ...row.details,
    id: row.id,
    sku: row.sku,
    name: row.name,
    status: row.status,
    price: row.price,
    categoryPath: row.category_path,
    createdAt: iso(row.created_at),
  };
  if (row.stock !== null) r.stock = row.stock;
  if (row.updated_at) r.updatedAt = iso(row.updated_at);
  return r;
}

// Everything that isn't a real column goes into `details` (undefined values are dropped).
function detailsOf(record) {
  const details = {};
  for (const [k, v] of Object.entries(record)) if (!CORE.includes(k) && v !== undefined) details[k] = v;
  return details;
}

function toHistory(h) {
  const e = { at: iso(h.at), type: h.type };
  if (h.change !== null) e.change = h.change;
  if (h.stock !== null) e.stock = h.stock;
  if (h.price_from !== null) e.from = h.price_from;
  if (h.price_to !== null) e.to = h.price_to;
  if (h.by_name !== null) e.by = h.by_name;
  if (h.note) e.note = h.note;
  if (h.order_id !== null) e.orderId = h.order_id;
  return e;
}

// Latest HISTORY_MAX movements per product (newest first), as { [productId]: [...] }.
async function historiesFor(ids) {
  if (!ids.length) return {};
  const rows = await query(
    `SELECT * FROM (
       SELECT h.*, row_number() OVER (PARTITION BY product_id ORDER BY at DESC, id DESC) AS n
       FROM stock_history h WHERE product_id = ANY($1)
     ) x WHERE n <= $2 ORDER BY product_id, at DESC, id DESC`,
    [ids, HISTORY_MAX]
  );
  const out = {};
  for (const h of rows) (out[h.product_id] ??= []).push(toHistory(h));
  return out;
}

const toProduct = (r, history = []) => ({ ...deriveProduct(r), sku: r.sku, categoryPath: r.categoryPath, status: r.status, createdAt: r.createdAt, history });

async function readRecords(where = "", params = []) {
  return (await query(`SELECT * FROM products ${where} ORDER BY sort_order, id`, params)).map(toRecord);
}

async function withHistory(records) {
  const h = await historiesFor(records.map((r) => r.id));
  return records.map((r) => toProduct(r, h[r.id] ?? []));
}

// ── Reading ──────────────────────────────────────────────────────────────────
// Products customers can see (active only), in catalogue order. Always read fresh per request.
export async function getProducts() {
  await connection();
  return (await readRecords("WHERE status = 'active'")).map((r) => toProduct(r));
}

// One product by id. Drafts are only returned when includeDrafts is set (admin preview).
export async function getProduct(id, { includeDrafts = false } = {}) {
  await connection();
  const [r] = await readRecords("WHERE id = $1", [String(id ?? "")]);
  if (!r || (r.status !== "active" && !includeDrafts)) return null;
  return (await withHistory([r]))[0];
}

// Everything, drafts included (admin).
export async function listAllProducts() {
  await connection();
  return withHistory(await readRecords());
}

// Raw records, for validation (e.g. checking a SKU isn't taken).
export async function listRecords() {
  return readRecords();
}

// ── Admin changes ────────────────────────────────────────────────────────────
async function freeId(db, name) {
  const base = slugify(name) || "product";
  const taken = new Set((await db.query("SELECT id FROM products WHERE id = $1 OR id LIKE $2", [base, `${base}-%`])).rows.map((r) => r.id));
  let id = base;
  for (let k = 2; taken.has(id); k++) id = `${base}-${k}`;
  return id;
}
const allSkus = async (db) => (await db.query("SELECT sku FROM products")).rows.map((r) => r.sku);

async function insertRecord(db, record, sortOrder) {
  await db.query(
    `INSERT INTO products (id, sku, name, status, price, stock, category_path, sort_order, details, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      record.id, record.sku, record.name, record.status ?? "active", Math.round(Number(record.price) || 0),
      typeof record.stock === "number" ? Math.max(0, Math.round(record.stock)) : null,
      Array.isArray(record.categoryPath) ? record.categoryPath : [], sortOrder, detailsOf(record),
      record.createdAt ?? new Date(), record.updatedAt ?? null,
    ]
  );
}

// Copies become drafts ("… (Copy)"), placed right after the original, so the shop doesn't show
// twins until they're published.
export async function duplicateProducts(ids) {
  return transaction(async (db) => {
    const made = [];
    for (const id of ids) {
      const { rows } = await db.query("SELECT * FROM products WHERE id = $1", [id]);
      if (!rows.length) continue;
      const src = toRecord(rows[0]);
      const after = (await db.query("SELECT min(sort_order) AS s FROM products WHERE sort_order > $1", [rows[0].sort_order])).rows[0].s;
      const sortOrder = after === null ? rows[0].sort_order + 1 : (rows[0].sort_order + after) / 2;
      const name = `${src.name.replace(/ \(Copy( \d+)?\)$/, "")} (Copy)`;
      const copy = { ...src, id: await freeId(db, name), name, sku: nextSku(src.name, await allSkus(db)), detailsId: src.detailsId ?? src.id, status: "draft", createdAt: new Date().toISOString(), updatedAt: undefined };
      await insertRecord(db, copy, sortOrder);
      made.push(copy.id);
    }
    return made;
  });
}

export async function deleteProducts(ids) {
  return (await query("DELETE FROM products WHERE id = ANY($1) RETURNING id", [ids])).length;
}

export async function setProductStatus(ids, status) {
  if (!["active", "draft"].includes(status)) return 0;
  return (await query("UPDATE products SET status = $2, updated_at = now() WHERE id = ANY($1) AND status <> $2 RETURNING id", [ids, status])).length;
}

// New product from Admin → Add New Product (already validated). Newest products go first.
// Returns the saved record.
export async function createProduct(record) {
  return transaction(async (db) => {
    const first = (await db.query("SELECT min(sort_order) AS s FROM products")).rows[0].s;
    const saved = { ...record, id: await freeId(db, record.name), sku: record.sku || nextSku(record.name, await allSkus(db)), createdAt: new Date().toISOString() };
    await insertRecord(db, saved, first === null ? 0 : first - 1);
    return saved;
  });
}

// Saves an edited product (already validated). id, SKU history, date added and any shop
// extras (deal %, accessory model…) are kept. Returns the saved record, or null if it's gone.
export async function updateProduct(id, changes) {
  return transaction(async (db) => {
    const { rows } = await db.query("SELECT * FROM products WHERE id = $1 FOR UPDATE", [id]);
    if (!rows.length) return null;
    const current = toRecord(rows[0]);
    const next = { ...current, ...changes, id, createdAt: current.createdAt, sku: changes.sku || current.sku, updatedAt: new Date().toISOString() };
    await db.query(
      `UPDATE products SET sku = $2, name = $3, status = $4, price = $5, stock = $6, category_path = $7, details = $8, updated_at = now()
       WHERE id = $1`,
      [
        id, next.sku, next.name, next.status ?? "active", Math.round(Number(next.price) || 0),
        typeof next.stock === "number" ? Math.max(0, Math.round(next.stock)) : null,
        Array.isArray(next.categoryPath) ? next.categoryPath : [], detailsOf(next),
      ]
    );
    return next;
  });
}

// ── Inventory ────────────────────────────────────────────────────────────────
const logHistory = (db, productId, e) =>
  db.query(
    `INSERT INTO stock_history (product_id, type, change, stock, price_from, price_to, by_name, note, order_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [productId, e.type, e.change ?? null, e.stock ?? null, e.from ?? null, e.to ?? null, e.by ?? null, e.note || null, e.orderId ?? null]
  );

// changes: [{ id, add }] — units to add. Products without a stock count start from 0.
// Returns the ids that changed.
export async function restockProducts(changes, by, note = "") {
  return transaction(async (db) => {
    const done = [];
    for (const { id, add } of changes) {
      if (!(add > 0)) continue;
      const { rows } = await db.query("UPDATE products SET stock = COALESCE(stock, 0) + $2, updated_at = now() WHERE id = $1 RETURNING stock", [id, Math.round(add)]);
      if (!rows.length) continue;
      await logHistory(db, id, { type: "restock", change: Math.round(add), stock: rows[0].stock, by, note });
      done.push(id);
    }
    return done;
  });
}

// Sets a product's normal price (any deal % still applies on top). Returns the record or null.
export async function setProductPrice(id, price, by) {
  return transaction(async (db) => {
    const { rows } = await db.query("SELECT * FROM products WHERE id = $1 FOR UPDATE", [id]);
    if (!rows.length) return null;
    const before = rows[0].price;
    const after = Math.round(Number(price));
    if (before === after) return toRecord(rows[0]);
    const updated = await db.query("UPDATE products SET price = $2, updated_at = now() WHERE id = $1 RETURNING *", [id, after]);
    await logHistory(db, id, { type: "price", from: before, to: after, by });
    return toRecord(updated.rows[0]);
  });
}

// Active / inactive from Inventory (same as Products' Publish / Move to drafts), with history.
export async function setProductsActive(ids, active, by) {
  return transaction(async (db) => {
    const status = active ? "active" : "draft";
    const { rows } = await db.query("UPDATE products SET status = $2, updated_at = now() WHERE id = ANY($1) AND status <> $2 RETURNING id", [ids, status]);
    for (const r of rows) await logHistory(db, r.id, { type: active ? "activated" : "deactivated", by });
    return rows.length;
  });
}

// A customer order takes units out of stock (only for products with a stock count).
// Done in the database in one step, so two orders at the same moment can't both use the last unit's count.
// lines: [{ id, qty }].
export async function takeStockForOrder(lines, orderId) {
  await transaction(async (db) => {
    for (const { id, qty } of lines) {
      const n = Math.max(0, Math.round(Number(qty) || 0));
      const { rows } = await db.query("UPDATE products SET stock = GREATEST(0, stock - $2), updated_at = now() WHERE id = $1 AND stock IS NOT NULL RETURNING stock", [id, n]);
      if (rows.length) await logHistory(db, id, { type: "sale", change: -n, stock: rows[0].stock, orderId });
    }
  });
}

// After a category (or sub-category) is renamed in Category Hub, move its products along.
// renames: [{ from: ["Old", ...], to: ["New", ...] }] — category path prefixes by name.
export async function renameCategoryPaths(renames) {
  if (!renames?.length) return 0;
  const same = (a, b) => slugify(a ?? "") === slugify(b ?? "");
  // Most specific first, so a renamed sub-category inside a renamed category moves correctly.
  const ordered = [...renames].sort((x, y) => y.from.length - x.from.length);
  return transaction(async (db) => {
    const { rows } = await db.query("SELECT id, category_path FROM products");
    let changed = 0;
    for (const { id, category_path: path } of rows) {
      const hit = ordered.find(({ from }) => from.every((name, i) => same(path[i], name)));
      if (!hit) continue;
      // A deeper rename already carries its parents' new names in `to`.
      await db.query("UPDATE products SET category_path = $2, updated_at = now() WHERE id = $1", [id, [...hit.to, ...path.slice(hit.to.length)]]);
      changed++;
    }
    return changed;
  });
}
