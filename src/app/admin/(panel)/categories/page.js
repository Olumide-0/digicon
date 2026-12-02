import { requireAdmin, can } from "@/lib/admin/auth";
import { getCategoryTree } from "@/lib/catalog/categories";
import { listAllProducts } from "@/lib/catalog/store";
import { slugify } from "@/data/categories";
import { StatCard } from "@/components/admin/AdminTable";
import CategoriesManager from "@/components/admin/CategoriesManager";

export const metadata = { title: "Category Hub" };

const PAGE_SIZE = 10;
// "April 23, 2024"
const longDate = (iso) => (iso ? new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "Africa/Lagos" }).format(new Date(iso)) : "—");
const pick = (v, allowed) => (typeof v === "string" && allowed.includes(v) ? v : "");

export default async function CategoryHubPage({ searchParams }) {
  const admin = await requireAdmin("products");
  const params = await searchParams;
  const [tree, products] = await Promise.all([getCategoryTree(), listAllProducts()]);
  const may = { create: can(admin, "products.create"), edit: can(admin, "products.edit"), delete: can(admin, "products.delete") };

  const filters = {
    q: typeof params.q === "string" ? params.q.trim().slice(0, 80) : "",
    status: pick(params.status, ["active", "inactive"]),
    sort: pick(params.sort, ["newest", "oldest"]),
  };
  const productsIn = (c) => products.filter((p) => slugify(p.categoryPath?.[0] ?? p.category ?? "") === c.slug);
  const words = filters.q.toLowerCase().split(/\s+/).filter(Boolean);
  let matches = tree.filter((c) => {
    const text = [c.name, ...c.children.flatMap((s) => [s.name, ...s.children.map((x) => x.name)])].join(" ").toLowerCase();
    return words.every((w) => text.includes(w)) && (!filters.status || (c.active !== false ? "active" : "inactive") === filters.status);
  });
  if (filters.sort) {
    const at = (c) => c.createdAt ?? "";
    matches = [...matches].sort((a, b) => (filters.sort === "newest" ? at(b).localeCompare(at(a)) : at(a).localeCompare(at(b))));
  }
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, Number(params.page) || 1), pages);
  const rows = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((c) => {
    const inCat = productsIn(c);
    return {
      id: c.id,
      name: c.name,
      subs: c.children.map((s) => s.name),
      subSubs: c.children.filter((s) => s.children.length).map((s) => ({ sub: s.name, items: s.children.map((x) => x.name) })),
      products: inCat.length,
      active: c.active !== false,
      added: longDate(c.createdAt),
    };
  });

  const subs = tree.reduce((n, c) => n + c.children.length, 0);
  const subSubs = tree.reduce((n, c) => n + c.children.reduce((m, s) => m + s.children.length, 0), 0);
  const activeCats = tree.filter((c) => c.active !== false).length;
  const activeProducts = products.filter((p) => p.status === "active").length;
  const stats = (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <StatCard title="Total Categories" value={tree.length} note={`${activeCats} active · ${tree.length - activeCats} inactive`} icon="bag" />
      <StatCard title="Total Subcategories" value={subs} note={`Across ${tree.length} categories`} icon="file" />
      <StatCard title="Total Sub-subcategories" value={subSubs} note={`Inside ${subs} subcategories`} icon="people" />
      <StatCard title="Total Active Products" value={activeProducts} note={`${products.length - activeProducts} hidden from the shop`} icon="alarm" />
    </div>
  );

  return (
    <CategoriesManager
      key={`${page}-${filters.q}-${filters.status}-${filters.sort}`}
      empty={tree.length === 0}
      tree={tree}
      rows={rows}
      stats={stats}
      filters={filters}
      page={page}
      pages={pages}
      total={matches.length}
      from={(page - 1) * PAGE_SIZE + 1}
      may={may}
    />
  );
}
