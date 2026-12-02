// Copies .data/categories.json and .data/catalog.json into the database:  npm run db:import-catalog
// Read-only on the JSON files (they stay as a backup). Each part is only imported while its tables
// are still empty, so running this again never duplicates or overwrites anything.
import { readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

async function readJson(name) {
  try {
    return JSON.parse(await readFile(path.join(process.cwd(), ".data", name), "utf8"));
  } catch (err) {
    if (err.code === "ENOENT") return null;
    throw err;
  }
}

const CORE = ["id", "sku", "name", "status", "price", "stock", "categoryPath", "createdAt", "updatedAt", "history"];
const details = (p) => Object.fromEntries(Object.entries(p).filter(([k, v]) => !CORE.includes(k) && v !== undefined));

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("BEGIN");

  // Categories
  const cats = (await readJson("categories.json"))?.categories;
  const haveCats = Number((await client.query("SELECT count(*) AS n FROM categories")).rows[0].n);
  if (!cats) console.log("Categories: no .data/categories.json — skipped.");
  else if (haveCats) console.log(`Categories: database already has ${haveCats} — skipped.`);
  else {
    let n = 0;
    const ins = (c, parent, position, column) =>
      client.query(
        "INSERT INTO categories (id, parent_id, name, slug, position, menu_column, active, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
        [c.id, parent, c.name, c.slug, position, column, c.active !== false, c.createdAt ?? null, c.updatedAt ?? null]
      );
    for (const [i, top] of cats.entries()) {
      await ins(top, null, i, null);
      n++;
      for (const [j, sub] of (top.children ?? []).entries()) {
        await ins(sub, top.id, j, sub.column ?? 0);
        n++;
        for (const [k, leaf] of (sub.children ?? []).entries()) {
          await ins(leaf, sub.id, k, null);
          n++;
        }
      }
    }
    console.log(`Categories: imported ${cats.length} main categories (${n} in total, with sub-categories).`);
  }

  // Products + stock history
  const products = (await readJson("catalog.json"))?.products;
  const haveProducts = Number((await client.query("SELECT count(*) AS n FROM products")).rows[0].n);
  if (!products) console.log("Products: no .data/catalog.json — skipped.");
  else if (haveProducts) console.log(`Products: database already has ${haveProducts} — skipped.`);
  else {
    let moves = 0;
    for (const [i, p] of products.entries()) {
      await client.query(
        `INSERT INTO products (id, sku, name, status, price, stock, category_path, sort_order, details, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [p.id, p.sku, p.name, p.status === "draft" ? "draft" : "active", Math.round(p.price), typeof p.stock === "number" ? p.stock : null,
          p.categoryPath ?? [], i, details(p), p.createdAt ?? new Date().toISOString(), p.updatedAt ?? null]
      );
      // JSON history is newest first; insert oldest first so ids follow time.
      for (const h of [...(p.history ?? [])].reverse()) {
        await client.query(
          `INSERT INTO stock_history (product_id, at, type, change, stock, price_from, price_to, by_name, note, order_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [p.id, h.at, h.type, h.change ?? null, h.stock ?? null, h.from ?? null, h.to ?? null, h.by ?? null, h.note || null, h.orderId ?? null]
        );
        moves++;
      }
    }
    console.log(`Products: imported ${products.length} products and ${moves} stock-history entries.`);
  }

  await client.query("COMMIT");
} catch (err) {
  await client.query("ROLLBACK");
  console.error("Import failed, nothing was changed:", err.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
