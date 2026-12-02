"use server";

import { revalidatePath } from "next/cache";
import { adminWith } from "@/lib/admin/auth";
import { deleteCategories, getCategoryTree, saveCategory, setCategoriesActive } from "./categories";
import { listAllProducts, renameCategoryPaths } from "./store";
import { slugify } from "@/data/categories";

// Category Hub / Create New Category. New categories need "products.create"; editing,
// status changes need "products.edit"; deleting needs "products.delete".
const NOPE = { error: "You don't have permission to do this. Ask a Super Admin." };
const refresh = () => revalidatePath("/", "layout"); // shop menu + admin pages

// Create (id = null) or update a whole category. Returns { id, tree, message }.
export async function saveCategoryAction(id, draft) {
  if (!(await adminWith(id ? "products.edit" : "products.create"))) return NOPE;
  const res = await saveCategory(id ?? null, draft);
  if (res.error) return res;
  await renameCategoryPaths(res.renames);
  refresh();
  return { id: res.id, tree: await getCategoryTree(), message: id ? "Category updated." : `“${String(draft?.name ?? "").trim()}” category created.` };
}

// Products filed under a main category (matched by name).
async function productCount(name) {
  return (await listAllProducts()).filter((p) => slugify(p.categoryPath?.[0] ?? p.category ?? "") === slugify(name)).length;
}

export async function deleteCategoriesAction(ids) {
  if (!(await adminWith("products.delete"))) return NOPE;
  const tree = await getCategoryTree();
  const list = tree.filter((c) => (Array.isArray(ids) ? ids : []).includes(c.id));
  if (!list.length) return { error: "Choose at least one category." };
  for (const c of list) {
    const n = await productCount(c.name);
    if (n) return { error: `“${c.name}” still has ${n} ${n === 1 ? "product" : "products"}. Move or delete them first.` };
  }
  const n = await deleteCategories(list.map((c) => c.id));
  refresh();
  return { message: `${n} ${n === 1 ? "category" : "categories"} deleted.` };
}

export async function setCategoriesActiveAction(ids, active) {
  if (!(await adminWith("products.edit"))) return NOPE;
  const n = await setCategoriesActive(Array.isArray(ids) ? ids : [], Boolean(active));
  refresh();
  return { message: `${n} ${n === 1 ? "category" : "categories"} marked ${active ? "active (back in the shop menu)" : "inactive (hidden from the shop menu)"}.` };
}
