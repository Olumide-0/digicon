import { requireAdmin, can } from "@/lib/admin/auth";
import { listAllProducts, LOW_STOCK } from "@/lib/catalog/store";
import { dateLabel } from "@/lib/team/format";
import { StatCard } from "@/components/admin/AdminTable";
import InventoryManager from "@/components/admin/InventoryManager";

export const metadata = { title: "Inventory Management" };

const PAGE_SIZE = 10;
const RECENT_DAYS = 30;
const VIEWS = ["low", "active", "recent"];
// Products added in the last RECENT_DAYS days.
const isRecent = (iso) => new Date(iso).getTime() >= Date.now() - RECENT_DAYS * 864e5;

const TZ = "Africa/Lagos";
const stamp = (iso) =>
  new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: TZ }).format(new Date(iso));

function HouseIcon() {
  return (
    <svg viewBox="0 0 48 48" className="size-11" aria-hidden>
      <path d="M8 22 24 9l16 13v17H8Z" fill="#fff3df" />
      <path d="M5 23 24 7l19 16-3 3L24 12.5 8 26Z" fill="#fff8ec" />
      <path d="M13 28h7v11h-7Z" fill="#ffd28a" />
      <path d="M24 26h12v8H24Z" fill="#ffe2b3" />
      <path d="M28 29.5h5" stroke="#ffb13b" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

// One History row (design: Date | Action made | Old Value | New Value | Updated by).
const money = (n) => `₦${Number(n).toLocaleString("en-NG")}`;
function historyRow(h) {
  const base = { date: dateLabel(h.at), when: stamp(h.at), note: h.note ?? "" };
  switch (h.type) {
    case "restock":
      return { ...base, action: "Stock Update", old: `${h.stock - h.change} units`, new: `${h.stock} units`, by: h.by ?? "—", detail: `Re-stocked +${h.change}` };
    case "sale":
      return { ...base, action: "Stock Update", old: `${h.stock - h.change} units`, new: `${h.stock} units`, by: `Order #${h.orderId}`, detail: `Sold ${-h.change}` };
    case "price":
      return { ...base, action: "Price edit", old: money(h.from), new: money(h.to), by: h.by ?? "—" };
    case "activated":
      return { ...base, action: "Status change", old: "Inactive", new: "Active", by: h.by ?? "—" };
    case "deactivated":
      return { ...base, action: "Status change", old: "Active", new: "Inactive", by: h.by ?? "—" };
    default:
      return { ...base, action: h.type, old: "—", new: "—", by: h.by ?? "—" };
  }
}
const lastRestock = (p) => {
  const r = (p.history ?? []).find((h) => h.type === "restock");
  return r ? { date: dateLabel(r.at), qty: r.change } : null;
};

export default async function InventoryPage({ searchParams }) {
  const admin = await requireAdmin("inventory");
  const params = await searchParams;
  const all = await listAllProducts();

  if (all.length === 0) {
    return (
      <>
        <div className="min-h-16 border-b border-neutral-200" />
        <div className="flex flex-1 flex-col items-center px-4 pt-20 pb-24 text-center sm:pt-28">
          <span className="grid size-24 place-items-center rounded-full bg-brand">
            <HouseIcon />
          </span>
          <h2 className="mt-7 text-2xl font-bold text-black sm:text-[1.75rem]">Your Inventory Is Currently Empty.</h2>
          <p className="mt-5 max-w-[22rem] text-sm leading-relaxed text-neutral-600">
            Any product added from Product Management will be reflected here, helping you track stock and manage your store effortlessly.
          </p>
        </div>
      </>
    );
  }

  const mainCategory = (p) => p.categoryPath?.[0] ?? p.category;
  const categories = [...new Set(all.map(mainCategory))].sort();
  const view = VIEWS.includes(params.view) ? params.view : "";
  const filters = {
    q: typeof params.q === "string" ? params.q.trim().slice(0, 80) : "",
    view,
    category: !view && categories.includes(params.category) ? params.category : "",
  };

  const tracked = (p) => typeof p.stock === "number";
  const isLow = (p) => tracked(p) && p.stock > 0 && p.stock <= LOW_STOCK;
  const words = filters.q.toLowerCase().split(/\s+/).filter(Boolean);
  let matches = all.filter((p) => {
    const text = `${p.name} ${p.sku} ${p.brand} ${(p.categoryPath ?? []).join(" ")}`.toLowerCase();
    return (
      words.every((w) => text.includes(w)) &&
      (!filters.category || mainCategory(p) === filters.category) &&
      (view !== "low" || (tracked(p) && p.stock <= LOW_STOCK)) &&
      (view !== "active" || p.status === "active") &&
      (view !== "recent" || isRecent(p.createdAt))
    );
  });
  if (view === "recent") matches = [...matches].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (view === "low") matches = [...matches].sort((a, b) => a.stock - b.stock);

  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, Number(params.page) || 1), pages);
  const rows = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((p) => ({
    id: p.id,
    name: p.name,
    sku: p.sku,
    category: mainCategory(p),
    added: dateLabel(p.createdAt),
    price: p.oldPrice ?? p.price,
    salePrice: p.oldPrice ? p.price : null,
    deal: p.deal ?? null,
    stock: tracked(p) ? p.stock : null,
    active: p.status === "active",
    status: p.status,
    history: (p.history ?? []).map(historyRow),
    lastRestock: lastRestock(p),
  }));

  const totalStock = all.filter(tracked).reduce((n, p) => n + p.stock, 0);
  const low = all.filter(isLow).length;
  const out = all.filter((p) => tracked(p) && p.stock === 0).length;
  const untracked = all.filter((p) => !tracked(p)).length;
  // Distinct category paths the products sit in, e.g. "Phones and Tablets > Accessories > AirPods".
  const subcategories = new Set(all.map((p) => (p.categoryPath ?? [p.category]).join(" > "))).size;
  const stats = (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <StatCard title="Total Stock" value={totalStock} note={untracked ? `${untracked} products not tracked yet` : "Units across all products"} icon="bag" />
      <StatCard title="Low stock" value={low} note={`${LOW_STOCK} units or fewer left`} icon="file" />
      <StatCard title="Out of Stock" value={out} note={out ? "Need re-stocking" : "Nothing sold out"} icon="people" />
      <StatCard title="Total Categories" value={subcategories} note={`In ${categories.length} main ${categories.length === 1 ? "category" : "categories"}`} icon="alarm" />
    </div>
  );

  return (
    <InventoryManager
      key={`${page}-${filters.q}-${filters.view}-${filters.category}`}
      rows={rows}
      stats={stats}
      filters={filters}
      categories={categories}
      page={page}
      pages={pages}
      total={matches.length}
      from={(page - 1) * PAGE_SIZE + 1}
      lowStock={LOW_STOCK}
      allProducts={all.map((p) => ({ id: p.id, name: p.name, sku: p.sku, stock: typeof p.stock === "number" ? p.stock : null }))}
      may={{ restock: can(admin, "inventory.restock"), price: can(admin, "inventory.update"), active: can(admin, "inventory.remove") }}
    />
  );
}
