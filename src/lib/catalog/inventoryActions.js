"use server";

import { revalidatePath } from "next/cache";
import { adminWith } from "@/lib/admin/auth";
import { listRecords, restockProducts, setProductPrice, setProductsActive } from "./store";

// Admin → Inventory Management. Each action checks its own permission on the server.
const NOPE = { error: "You don't have permission to do this. Ask a Super Admin." };
const MAX_UNITS = 100_000;
const refresh = () => revalidatePath("/", "layout");
const by = (admin) => `${admin.firstName} ${admin.lastName}`.trim() || admin.email;

// "Re-stock Product": changes = [{ id, add }].
export async function restockAction(changes, note) {
  const admin = await adminWith("inventory.restock");
  if (!admin) return NOPE;
  const known = new Set((await listRecords()).map((r) => r.id));
  const list = (Array.isArray(changes) ? changes : [])
    .map((c) => ({ id: String(c?.id ?? ""), add: Math.floor(Number(c?.add)) }))
    .filter((c) => known.has(c.id) && c.add > 0);
  if (!list.length) return { error: "Enter how many units to add (1 or more)." };
  if (list.some((c) => c.add > MAX_UNITS)) return { error: `Add at most ${MAX_UNITS.toLocaleString()} units at a time.` };
  const done = await restockProducts(list, by(admin), String(note ?? "").trim().slice(0, 200));
  refresh();
  return { message: `${done.length} ${done.length === 1 ? "product" : "products"} re-stocked.` };
}

// "Update Price": the product's normal price in naira.
export async function updatePriceAction(id, price) {
  const admin = await adminWith("inventory.update");
  if (!admin) return NOPE;
  const n = Math.round(Number(String(price ?? "").replace(/[,\s₦]/g, "")));
  if (!Number.isFinite(n) || n <= 0) return { error: "Enter a price above ₦0." };
  if (n > 100_000_000) return { error: "That price looks too high." };
  const saved = await setProductPrice(String(id), n, by(admin));
  if (!saved) return { error: "That product no longer exists." };
  refresh();
  // The shop rounds deal prices to the nearest ₦1,000 (see src/data/products.js).
  const sale = saved.deal ? Math.round((n * (100 - saved.deal)) / 100 / 1000) * 1000 : null;
  const naira = (x) => `₦${x.toLocaleString("en-NG")}`;
  return { message: `${saved.name} now costs ${naira(n)}${sale ? ` (${naira(sale)} with its ${saved.deal}% deal)` : ""}.` };
}

// "Mark Inactive" / "Mark Active": hide products from the shop, or show them again.
export async function setActiveAction(ids, active) {
  const admin = await adminWith("inventory.remove");
  if (!admin) return NOPE;
  const known = new Set((await listRecords()).map((r) => r.id));
  const list = [...new Set(Array.isArray(ids) ? ids : [])].filter((id) => known.has(id));
  if (!list.length) return { error: "Tick at least one product." };
  const n = await setProductsActive(list, Boolean(active), by(admin));
  refresh();
  return { message: `${n} ${n === 1 ? "product" : "products"} marked ${active ? "active (back in the shop)" : "inactive (hidden from the shop)"}.` };
}
