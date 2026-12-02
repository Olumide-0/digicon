"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { restockAction, setActiveAction, updatePriceAction } from "@/lib/catalog/inventoryActions";
import { PlusIcon } from "./AdminTable";
import useFloatingMenu from "./useFloatingMenu";

const naira = (n) => `₦${Math.round(n).toLocaleString("en-NG")}`;
const button =
  "inline-flex h-10 items-center gap-2 rounded-md border border-neutral-300 bg-white px-3.5 text-[13px] text-neutral-600 transition hover:border-ink hover:text-ink disabled:cursor-not-allowed disabled:opacity-50";
const primary = "h-10 rounded-md bg-brand px-4 text-[13px] font-medium text-white transition hover:bg-brand-hover disabled:opacity-60";
const field = "h-11 w-full rounded-md border border-neutral-200 bg-white px-4 text-sm text-ink placeholder:text-xs placeholder:text-neutral-400 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20";

function useOutside(open, close) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => !ref.current?.contains(e.target) && close();
    const onKey = (e) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

const Chevron = ({ open }) => (
  <svg viewBox="0 0 24 24" className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

function Checkbox({ checked, onChange, label, indeterminate = false, disabled }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      disabled={disabled}
      onChange={onChange}
      aria-label={label}
      className="size-4 cursor-pointer appearance-none rounded-[3px] border border-current bg-transparent align-middle transition checked:border-brand checked:bg-brand checked:bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 16 16%22><path d=%22M4 8.5l2.5 2.5L12 5.5%22 fill=%22none%22 stroke=%22white%22 stroke-width=%222%22/></svg>')] indeterminate:border-brand indeterminate:bg-brand disabled:cursor-not-allowed disabled:opacity-30"
    />
  );
}

// Grey pop-over list (design), current choice highlighted white.
function PopList({ items, current, hrefFor, onPick, width = "w-44" }) {
  return (
    <div className={`absolute top-full left-0 z-30 mt-2 ${width} rounded-lg bg-neutral-200 p-1.5 shadow-xl`}>
      {items.map(([value, label]) => {
        const on = current === value;
        return (
          <Link
            key={value || "all"}
            href={hrefFor(value)}
            onClick={onPick}
            aria-current={on ? "true" : undefined}
            className={`block rounded-md px-3 py-2 text-[11px] transition ${on ? "bg-white font-medium text-ink shadow-sm" : "text-neutral-600 hover:bg-white/70"}`}
          >
            {label}
          </Link>
        );
      })}
    </div>
  );
}

// "Filter by ⌄" → All Categories (then "<category> ⌄") / Low Stock / Active Products / Recently Added.
function FilterBar({ filters, categories, buildHref }) {
  const views = [
    ["", "All Categories"],
    ["low", "Low Stock"],
    ["active", "Active Products"],
    ["recent", "Recently Added Product"],
  ];
  const [open, setOpen] = useState(null);
  const ref = useOutside(Boolean(open), () => setOpen(null));
  const touched = filters.view || filters.category;
  const viewLabel = touched ? views.find(([v]) => v === filters.view)[1] : "Filter by";
  return (
    <div ref={ref} className="flex flex-wrap items-center gap-3">
      <div className="relative">
        <button type="button" onClick={() => setOpen(open === "view" ? null : "view")} aria-expanded={open === "view"} className="inline-flex h-10 items-center gap-3 rounded-md bg-black px-4 text-xs font-medium text-white transition hover:bg-ink">
          {viewLabel}
          <Chevron open={open === "view"} />
        </button>
        {open === "view" && <PopList items={views} current={touched ? filters.view : null} hrefFor={(v) => buildHref({ view: v, category: "", page: "" })} onPick={() => setOpen(null)} />}
      </div>
      {!filters.view && (
        <div className="relative">
          <button type="button" onClick={() => setOpen(open === "cat" ? null : "cat")} aria-expanded={open === "cat"} className="inline-flex h-10 max-w-52 items-center gap-2 rounded-md px-2 text-xs font-medium text-ink hover:bg-neutral-100">
            <span className="truncate">{filters.category || "Every category"}</span>
            <Chevron open={open === "cat"} />
          </button>
          {open === "cat" && <PopList width="w-52" items={[["", "Every category"], ...categories.map((c) => [c, c])]} current={filters.category} hrefFor={(c) => buildHref({ category: c, view: "", page: "" })} onPick={() => setOpen(null)} />}
        </div>
      )}
      {touched && (
        <Link href="/admin/inventory" className="text-xs font-medium text-brand hover:underline">
          Clear filter
        </Link>
      )}
    </div>
  );
}

function RowMenu({ row, may, onPick }) {
  const { open, setOpen, toggle, ref, style } = useFloatingMenu();
  const items = [["details", "View Details"], ["history", "View History"], may.price && ["price", "Update Price"], may.restock && ["restock", "Re-stock"]].filter(Boolean);
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={toggle} aria-label={`Actions for ${row.name}`} aria-expanded={open} aria-haspopup="menu" className="grid size-7 place-items-center rounded hover:bg-neutral-100">
        <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
          <circle cx="12" cy="5" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="12" cy="19" r="1.8" />
        </svg>
      </button>
      {open && (
        <div role="menu" style={style} className="fixed z-50 w-36 rounded-lg bg-neutral-200 p-1.5 shadow-xl">
          {items.map(([key, label], i) => (
            <button
              key={key}
              role="menuitem"
              type="button"
              onClick={() => {
                setOpen(false);
                onPick(key, row);
              }}
              className={`block w-full rounded-md px-3 py-2 text-center text-[11px] transition ${i === 0 ? "bg-white font-medium text-ink shadow-sm" : "text-neutral-600 hover:bg-white/70"}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Modal({ title, subtitle, onClose, children, footer, wide = false }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-800/55 backdrop-blur-[2px] sm:p-6">
      <div role="dialog" aria-modal="true" aria-labelledby="inv-modal-title" className={`flex h-full w-full flex-col overflow-y-auto bg-white px-5 pt-8 pb-6 text-left text-ink sm:h-auto sm:max-h-full sm:rounded-sm sm:px-8 sm:pt-9 sm:pb-8 ${wide ? "sm:max-w-[40rem]" : "sm:max-w-[32rem]"}`}>
        <div className="flex items-start justify-between gap-6">
          <div className="min-w-0">
            <h2 id="inv-modal-title" className="text-lg font-semibold text-black">
              {title}
            </h2>
            {subtitle && <p className="mt-2 text-sm text-neutral-600">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="-mt-1 p-1 text-black transition hover:text-brand">
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
              <path d="M5 5l14 14M19 5 5 19" />
            </svg>
          </button>
        </div>
        <div className="mt-7 flex-1 space-y-6">{children}</div>
        {footer && <div className="mt-9 flex justify-end gap-3">{footer}</div>}
      </div>
    </div>
  );
}

// "Restock Product" (design): SKU + Quantity per product, "Confirm Re-stock".
// Ticked products come in pre-filled; otherwise type (or pick) a SKU.
// Stable keys for the SKU/Quantity rows.
let lineSeq = 0;
const blankLine = () => ({ key: `line-${++lineSeq}`, sku: "", qty: "" });

function RestockModal({ products, allProducts, onClose, onDone }) {
  const [lines, setLines] = useState(() => (products.length ? products.map((p) => ({ key: p.id, sku: p.sku, qty: "" })) : [blankLine()]));
  const [note, setNote] = useState("");
  const [error, setError] = useState(null);
  const [pending, start] = useTransition();
  const bySku = (sku) => allProducts.find((p) => p.sku.toLowerCase() === sku.trim().toLowerCase());
  const set = (i, patch) => {
    setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
    setError(null);
  };
  const save = () => {
    const filled = lines.filter((l) => l.sku.trim() || l.qty);
    if (!filled.length) return setError("Enter a SKU and the quantity received.");
    for (const l of filled) {
      if (!bySku(l.sku)) return setError(`No product has the SKU “${l.sku.trim() || "…"}”.`);
      if (!(Number(l.qty) > 0)) return setError(`Enter the quantity received for ${l.sku.trim().toUpperCase()}.`);
    }
    const changes = filled.map((l) => ({ id: bySku(l.sku).id, add: Number(l.qty) }));
    start(async () => {
      const res = await restockAction(changes, note);
      if (res.error) return setError(res.error);
      onDone(res);
    });
  };
  return (
    <Modal
      title="Restock Product"
      onClose={onClose}
      wide
      footer={
        <button type="button" onClick={save} disabled={pending} className={primary}>
          {pending ? "Saving…" : "Confirm Re-stock"}
        </button>
      }
    >
      <datalist id="sku-list">
        {allProducts.map((p) => (
          <option key={p.id} value={p.sku}>
            {p.name}
          </option>
        ))}
      </datalist>
      {lines.map((l, i) => {
        const p = bySku(l.sku);
        return (
          <div key={l.key} className={i > 0 ? "border-t border-neutral-100 pt-6" : ""}>
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor={`sku-${l.key}`} className="mb-2.5 block text-sm font-medium text-black">
                  SKU
                </label>
                <input id={`sku-${l.key}`} list="sku-list" value={l.sku} onChange={(e) => set(i, { sku: e.target.value.toUpperCase() })} placeholder="Input SKU" autoComplete="off" className={`${field} uppercase placeholder:normal-case`} autoFocus={i === 0 && !l.sku} />
              </div>
              <div>
                <label htmlFor={`qty-${l.key}`} className="mb-2.5 block text-sm font-medium text-black">
                  Quantity
                </label>
                <input id={`qty-${l.key}`} value={l.qty} onChange={(e) => set(i, { qty: e.target.value.replace(/\D/g, "").slice(0, 6) })} inputMode="numeric" placeholder="Input New Quantity" className={field} autoFocus={i === 0 && Boolean(l.sku)} />
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3 text-xs">
              <span className={p ? "text-neutral-600" : "text-neutral-400"}>
                {p ? `${p.name} · now ${p.stock == null ? "not tracked" : `${p.stock} units`}${Number(l.qty) > 0 ? ` → ${(p.stock ?? 0) + Number(l.qty)} units` : ""}` : l.sku ? "No product with this SKU yet" : "Start typing a SKU to pick a product"}
              </span>
              {lines.length > 1 && (
                <button type="button" onClick={() => setLines(lines.filter((_, j) => j !== i))} className="shrink-0 text-red-600 hover:underline">
                  Remove
                </button>
              )}
            </div>
          </div>
        );
      })}
      <button type="button" onClick={() => setLines([...lines, blankLine()])} className="text-xs font-medium text-brand hover:underline">
        + Re-stock another product
      </button>
      <div>
        <label htmlFor="restock-note" className="mb-2.5 block text-sm font-medium text-black">
          Note <span className="font-normal text-neutral-500">(optional)</span>
        </label>
        <input id="restock-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="e.g. Delivery from supplier, invoice #1042" className={field} />
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </Modal>
  );
}

// "Update Product Price Information" (design): Old Price | New Price → "Update New Price".
function PriceModal({ row, onClose, onDone }) {
  const [price, setPrice] = useState("");
  const [error, setError] = useState(null);
  const [pending, start] = useTransition();
  const n = Number(price.replace(/,/g, ""));
  const sale = row.deal && n > 0 ? Math.round((n * (100 - row.deal)) / 100 / 1000) * 1000 : null;
  const save = () =>
    start(async () => {
      if (!(n > 0)) return setError("Enter the new price.");
      const res = await updatePriceAction(row.id, price);
      if (res.error) return setError(res.error);
      onDone(res);
    });
  return (
    <Modal
      title="Update Product Price Information"
      subtitle={row.name}
      onClose={onClose}
      wide
      footer={
        <button type="button" disabled={pending} onClick={save} className={primary}>
          {pending ? "Saving…" : "Update New Price"}
        </button>
      }
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="old-price" className="mb-2.5 block text-sm font-medium text-black">
            Old Price
          </label>
          <input id="old-price" readOnly value={`₦${row.price.toLocaleString("en-NG", { minimumFractionDigits: 2 })}`} className={`${field} bg-neutral-50 text-neutral-700`} />
        </div>
        <div>
          <label htmlFor="new-price" className="mb-2.5 block text-sm font-medium text-black">
            New Price
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-sm text-neutral-500">₦</span>
            <input
              id="new-price"
              value={price}
              onChange={(e) => {
                setPrice(e.target.value.replace(/[^\d,]/g, ""));
                setError(null);
              }}
              onBlur={() => n > 0 && setPrice(n.toLocaleString("en-NG"))}
              onKeyDown={(e) => e.key === "Enter" && save()}
              inputMode="numeric"
              placeholder="Input New product price"
              className={`${field} pl-8`}
              autoFocus
            />
          </div>
        </div>
      </div>
      {row.deal ? (
        <p className="text-xs text-neutral-500">
          This product has a {row.deal}% deal, so customers {sale ? <>will pay <b className="text-ink">{naira(sale)}</b></> : "pay the deal price"}.
        </p>
      ) : null}
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </Modal>
  );
}

const HISTORY_PER_PAGE = 7;

// "History for <product> (SKU: …)" (design): Date | Action made | Old Value | New Value | Updated by.
function HistoryModal({ row, onClose }) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(row.history.length / HISTORY_PER_PAGE));
  const shown = row.history.slice((page - 1) * HISTORY_PER_PAGE, page * HISTORY_PER_PAGE);
  const pbtn = "grid h-6 min-w-6 place-items-center rounded-sm px-1.5 text-[11px] transition";
  return (
    <Modal title={`History for ${row.name} (SKU: ${row.sku})`} onClose={onClose} wide>
      {row.history.length === 0 ? (
        <p className="rounded-md bg-neutral-50 px-4 py-6 text-center text-sm text-neutral-500">No changes recorded yet. Re-stocks, sales, price and status changes will show here.</p>
      ) : (
        <>
          <div className="-mx-1 overflow-x-auto">
            <table className="w-full min-w-[34rem] text-left text-xs">
              <thead>
                <tr className="border-b border-neutral-200 text-ink">
                  {["Date", "Action made", "Old Value", "New Value", "Updated by"].map((h) => (
                    <th key={h} scope="col" className="px-1 pb-5 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((h, i) => (
                  <tr key={i} className="border-b border-neutral-200 text-neutral-700" title={[h.when, h.detail, h.note].filter(Boolean).join(" · ")}>
                    <td className="px-1 py-4">{h.date}</td>
                    <td className="px-1 py-4">{h.action}</td>
                    <td className="px-1 py-4">{h.old}</td>
                    <td className="px-1 py-4">{h.new}</td>
                    <td className="px-1 py-4">{h.by}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <nav aria-label="History pages" className="flex justify-end gap-1.5">
              {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
                <button key={p} type="button" onClick={() => setPage(p)} aria-current={p === page ? "page" : undefined} className={`${pbtn} ${p === page ? "bg-brand font-semibold text-white" : "border border-neutral-300 hover:border-ink"}`}>
                  {p}
                </button>
              ))}
              <button type="button" onClick={() => setPage((p) => Math.min(pages, p + 1))} disabled={page === pages} className={`${pbtn} bg-brand px-2.5 font-semibold text-white disabled:opacity-40`}>
                Next
              </button>
            </nav>
          )}
        </>
      )}
    </Modal>
  );
}

// "Inventory Details" (design): product information at a glance.
function DetailsModal({ row, lowStock, onClose }) {
  const items = [
    ["Product Name", row.name],
    ["Low Stock Threshold", `${lowStock} units`],
    ["SKU", row.sku],
    ["Last Restocked Date", row.lastRestock?.date ?? "Not re-stocked yet"],
    ["Status", row.active ? "Active" : "Inactive", row.active ? "text-green-600" : "text-neutral-500"],
    ["Last Restock Quantity", row.lastRestock ? `${row.lastRestock.qty} units` : "—"],
    ["Category", row.category],
    ["Current Stock Level", row.stock == null ? "Not tracked" : `${row.stock} units`, row.stock === 0 ? "text-red-600" : row.stock != null && row.stock <= lowStock ? "text-amber-600" : ""],
  ];
  return (
    <Modal title="Inventory Details" onClose={onClose}>
      <p className="text-sm text-ink">Product Information</p>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-9 rounded-xl border border-neutral-200 px-6 py-8 sm:px-10">
        {items.map(([label, value, tone]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs font-semibold text-ink">{label}</dt>
            <dd className={`mt-3 text-xs break-words ${tone || "text-neutral-500"}`}>{value}</dd>
          </div>
        ))}
      </dl>
      <Link href={`/admin/products/${row.id}`} className="inline-block text-xs font-medium text-brand hover:underline">
        Open full product page →
      </Link>
    </Modal>
  );
}

// Admin → Inventory Management list.
export default function InventoryManager({ rows, stats, filters, categories, page, pages, total, from, lowStock, allProducts, may }) {
  const router = useRouter();
  const [selected, setSelected] = useState([]);
  const [modal, setModal] = useState(null);
  const [toast, setToast] = useState(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const ids = rows.map((r) => r.id);
  const picked = selected.filter((id) => ids.includes(id));
  const pickedRows = rows.filter((r) => picked.includes(r.id));
  const allOn = rows.length > 0 && picked.length === rows.length;
  // "Mark Inactive", or "Mark Active" when everything ticked is already inactive.
  const activating = pickedRows.length > 0 && pickedRows.every((r) => !r.active);

  const buildHref = (change) => {
    const next = { ...filters, page: page > 1 ? String(page) : "", ...change };
    const qs = new URLSearchParams(Object.entries(next).filter(([, v]) => v));
    return `/admin/inventory${qs.size ? `?${qs}` : ""}`;
  };
  const done = (res) => {
    setToast(res.error ? { error: true, text: res.error } : { text: res.message });
    if (!res.error) {
      setModal(null);
      setSelected([]);
    }
    router.refresh();
  };
  const onPick = (key, row) => {
    if (key === "details") setModal({ type: "details", row });
    else if (key === "history") setModal({ type: "history", row });
    else if (key === "price") setModal({ type: "price", row });
    else if (key === "restock") setModal({ type: "restock", products: [row] });
  };
  const stockCell = (r) =>
    r.stock == null ? (
      <span className="text-neutral-400">Not tracked</span>
    ) : r.stock === 0 ? (
      <span className="font-medium text-red-600">Out of stock</span>
    ) : (
      <span className={r.stock <= lowStock ? "font-medium text-amber-600" : undefined}>
        {r.stock} {r.stock === 1 ? "unit" : "units"} Left
      </span>
    );

  const btn = "grid h-7 min-w-7 place-items-center rounded-sm px-2 text-xs transition";
  return (
    <>
      <div className="flex min-h-16 flex-wrap items-center justify-end gap-2 border-b border-neutral-200 px-4 py-3 sm:px-6 lg:px-9">
        {may.restock && (
          <button type="button" onClick={() => setModal({ type: "restock", products: pickedRows })} className={button}>
            <PlusIcon />
            Re-stock Product{picked.length > 1 ? ` (${picked.length})` : ""}
          </button>
        )}
        {may.active && (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              picked.length
                ? start(async () => done(await setActiveAction(picked, activating)))
                : setToast({ text: "Tick the products you want to mark inactive in the table first." })
            }
            className={button}
          >
            {activating ? "Mark Active" : "Mark Inactive"}
            {picked.length > 1 ? ` (${picked.length})` : ""}
          </button>
        )}
      </div>

      <div className="px-4 pt-7 pb-12 sm:px-6 lg:px-9">
        <h2 className="text-xl font-semibold">Quick Stats</h2>
        <div className="mt-5">{stats}</div>

        <div className="mt-10 flex flex-col gap-3 sm:mt-14 sm:flex-row sm:items-center sm:justify-between">
          <FilterBar filters={filters} categories={categories} buildHref={buildHref} />
          <form action="/admin/inventory" role="search" className="flex w-full items-center gap-2 sm:w-auto">
            {["view", "category"].map((k) => filters[k] && <input key={k} type="hidden" name={k} value={filters[k]} />)}
            <label htmlFor="inv-search" className="sr-only">
              Search inventory
            </label>
            <input
              id="inv-search"
              name="q"
              type="search"
              defaultValue={filters.q}
              placeholder="Search by product name, SKU, or category."
              className="h-10 min-w-0 flex-1 rounded-md bg-neutral-200/80 px-4 text-xs text-ink placeholder:text-neutral-500 outline-none focus:ring-2 focus:ring-brand/30 sm:w-80 sm:flex-none lg:w-[19.5rem]"
            />
            <button type="submit" aria-label="Search" className="grid h-10 w-14 shrink-0 place-items-center rounded-full bg-brand text-white transition hover:bg-brand-hover">
              <svg viewBox="0 0 24 24" className="size-4.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                <circle cx="11" cy="11" r="6.5" />
                <path d="m16 16 4 4" />
              </svg>
            </button>
          </form>
        </div>
        {filters.q && (
          <p className="mt-4 text-xs text-neutral-600">
            {total} {total === 1 ? "result" : "results"} for “<span className="font-medium text-ink">{filters.q}</span>” ·{" "}
            <Link href="/admin/inventory" className="font-medium text-brand hover:underline">
              Clear search
            </Link>
          </p>
        )}

        <div className="mt-8 overflow-hidden border border-neutral-200 bg-white sm:mt-10">
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[56rem] table-fixed text-left text-xs">
              <colgroup>
                <col className="w-14" />
                <col className="w-[20%]" />
                <col className="w-[12%]" />
                <col className="w-[15%]" />
                <col className="w-[11%]" />
                <col className="w-[12%]" />
                <col className="w-[13%]" />
                <col className="w-[9%]" />
                <col className="w-12" />
              </colgroup>
              <thead className="bg-[#606169] text-white">
                <tr>
                  <th scope="col" className="py-5 pl-5">
                    <Checkbox checked={allOn} indeterminate={picked.length > 0 && !allOn} disabled={!may.restock && !may.active} onChange={() => setSelected(allOn ? [] : ids)} label="Select all products on this page" />
                  </th>
                  {["Product Name", "SKU", "Category", "Date Added", "Price", "Stock Unit", "Status"].map((h) => (
                    <th key={h} scope="col" className="py-5 pr-3 font-normal">
                      {h}
                    </th>
                  ))}
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-14 text-center text-sm text-neutral-500">
                      No products match. Try another search or clear the filter.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => {
                    const on = picked.includes(r.id);
                    return (
                      <tr key={r.id} className={`border-b border-neutral-200 text-neutral-800 ${on ? "bg-brand/5" : ""}`}>
                        <td className="py-5 pl-5 text-neutral-700">
                          {(may.restock || may.active) && <Checkbox checked={on} onChange={() => setSelected(on ? picked.filter((x) => x !== r.id) : [...picked, r.id])} label={`Select ${r.name}`} />}
                        </td>
                        <td className="py-5 pr-3">
                          <button type="button" onClick={() => setModal({ type: "details", row: r })} className="line-clamp-2 text-left hover:text-brand hover:underline" title={r.name}>
                            {r.name}
                          </button>
                        </td>
                        <td className="truncate py-5 pr-3" title={r.sku}>
                          {r.sku}
                        </td>
                        <td className="py-5 pr-3">{r.category}</td>
                        <td className="py-5 pr-3">{r.added}</td>
                        <td className="py-5 pr-3">
                          {naira(r.salePrice ?? r.price)}
                          {r.salePrice && <span className="block text-[10px] text-neutral-400 line-through">{naira(r.price)}</span>}
                        </td>
                        <td className="py-5 pr-3">{stockCell(r)}</td>
                        <td className={`py-5 pr-3 font-semibold ${r.active ? "text-green-600" : "text-neutral-400"}`}>{r.active ? "Active" : "Inactive"}</td>
                        <td className="py-5 pr-3">
                          <RowMenu row={r} may={may} onPick={onPick} />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col items-center justify-between gap-3 px-4 py-3 text-xs text-neutral-600 sm:flex-row">
            <p>{total ? `Showing ${from}–${from + rows.length - 1} of ${total} products` : ""}</p>
            {pages > 1 && (
              <nav aria-label="Inventory pages" className="flex flex-wrap items-center gap-1.5">
                {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
                  <Link key={p} href={buildHref({ page: p > 1 ? String(p) : "" })} aria-current={p === page ? "page" : undefined} className={`${btn} ${p === page ? "bg-brand font-semibold text-white" : "border border-neutral-300 hover:border-ink"}`}>
                    {p}
                  </Link>
                ))}
                {page < pages ? (
                  <Link href={buildHref({ page: String(page + 1) })} className={`${btn} bg-brand font-semibold text-white`}>
                    Next
                  </Link>
                ) : (
                  <span aria-disabled="true" className={`${btn} bg-brand font-semibold text-white opacity-40`}>
                    Next
                  </span>
                )}
              </nav>
            )}
          </div>
        </div>
      </div>

      {modal?.type === "restock" && <RestockModal products={modal.products} allProducts={allProducts} onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === "price" && <PriceModal row={modal.row} onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === "history" && <HistoryModal row={modal.row} onClose={() => setModal(null)} />}
      {modal?.type === "details" && <DetailsModal row={modal.row} lowStock={lowStock} onClose={() => setModal(null)} />}
      {toast && (
        <p role="status" className={`fixed right-4 bottom-4 z-50 max-w-xs rounded-lg px-4 py-3 text-sm text-white shadow-xl ${toast.error ? "bg-red-600" : "bg-ink"}`}>
          {toast.text}
        </p>
      )}
    </>
  );
}
