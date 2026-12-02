"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import SelectField from "@/components/ui/SelectField";
import { ORDER_STATUSES, PAYMENT_STATUSES } from "@/lib/checkout/orderStatus";
import { bulkUpdateStatusAction, updateOrderAction } from "@/lib/checkout/adminActions";
import ShipmentModal from "./ShipmentModal";
import { PlusIcon } from "./AdminTable";
import useFloatingMenu from "./useFloatingMenu";

const naira = (n) => `₦${Math.round(n).toLocaleString("en-NG")}`;
const button =
  "inline-flex h-10 items-center gap-2 rounded-md border border-neutral-300 bg-white px-3.5 text-[13px] text-neutral-600 transition hover:border-ink hover:text-ink disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-neutral-300 disabled:hover:text-neutral-600";
const primary = "h-10 rounded-md bg-brand px-4 text-[13px] font-medium text-white transition hover:bg-brand-hover disabled:opacity-60";
const field = "h-11 w-full rounded-md border border-neutral-200 bg-white px-4 text-sm text-ink placeholder:text-neutral-400 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20";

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

// Grey pop-over list (design): white highlighted item for the current choice.
function PopList({ items, current, onPick, hrefFor }) {
  return (
    <div className="absolute top-full left-0 z-30 mt-2 w-36 rounded-lg bg-neutral-200 p-1.5 shadow-xl">
      {items.map(([value, label]) => {
        const on = current === value;
        const cls = `block w-full rounded-md px-3 py-2 text-center text-[11px] transition ${on ? "bg-white font-medium text-ink shadow-sm" : "text-neutral-600 hover:bg-white/70"}`;
        return hrefFor ? (
          <Link key={value || "all"} href={hrefFor(value)} onClick={onPick} aria-current={on ? "true" : undefined} className={cls}>
            {label}
          </Link>
        ) : (
          <button key={value} type="button" onClick={() => onPick(value)} className={cls}>
            {label}
          </button>
        );
      })}
    </div>
  );
}

// Two-step filter from the design: "Filter by ⌄" → category → "<value> ⌄".
function FilterBar({ filters, customers, dateFilters, buildHref }) {
  const categories = [
    ["status", "Order Status", [["", "All"], ...Object.entries(ORDER_STATUSES).map(([k, v]) => [k, v.label])]],
    ["date", "Order Date", [["", "Any time"], ...dateFilters]],
    ["customer", "Customer Name", [["", "Everyone"], ...customers]],
    ["payment", "Payment Status", [["", "All"], ...Object.entries(PAYMENT_STATUSES)]],
  ];
  const initial = categories.find(([k]) => filters[k])?.[0] ?? null;
  const [cat, setCat] = useState(initial);
  const [open, setOpen] = useState(null); // "cat" | "value"
  const ref = useOutside(Boolean(open), () => setOpen(null));
  const current = categories.find(([k]) => k === cat);
  const valueLabel = current?.[2].find(([v]) => v === (filters[cat] ?? ""))?.[1] ?? "All";
  const active = categories.filter(([k]) => filters[k]).length;

  return (
    <div ref={ref} className="flex flex-wrap items-center gap-3">
      <div className="relative">
        <button type="button" onClick={() => setOpen(open === "cat" ? null : "cat")} aria-expanded={open === "cat"} className="inline-flex h-10 items-center gap-3 rounded-md bg-black px-4 text-xs font-medium text-white transition hover:bg-ink">
          {current ? current[1] : "Filter by"}
          {active > 1 && <span className="grid size-4.5 place-items-center rounded-full bg-brand text-[10px]">{active}</span>}
          <Chevron open={open === "cat"} />
        </button>
        {open === "cat" && (
          <PopList
            items={categories.map(([k, label]) => [k, label])}
            current={cat}
            onPick={(k) => {
              setCat(k);
              setOpen("value");
            }}
          />
        )}
      </div>
      {current && (
        <div className="relative">
          <button type="button" onClick={() => setOpen(open === "value" ? null : "value")} aria-expanded={open === "value"} className="inline-flex h-10 max-w-48 items-center gap-2 rounded-md px-2 text-xs font-medium text-ink hover:bg-neutral-100">
            <span className="truncate">{valueLabel}</span>
            <Chevron open={open === "value"} />
          </button>
          {open === "value" && <PopList items={current[2]} current={filters[cat] ?? ""} hrefFor={(v) => buildHref({ [cat]: v, page: "" })} onPick={() => setOpen(null)} />}
        </div>
      )}
      {active > 0 && (
        <Link href="/admin/orders" className="text-xs font-medium text-brand hover:underline">
          Clear filters
        </Link>
      )}
    </div>
  );
}

function RowMenu({ row, may, onPick }) {
  const { open, setOpen, toggle, ref, style } = useFloatingMenu();
  const items = [
    may.status && row.canShip && ["ship", "Start Shipment"],
    ["view", "View Details"],
    (may.status || may.edit) && ["update", "Update Order"],
  ].filter(Boolean);
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={toggle} aria-label={`Actions for order ${row.id}`} aria-expanded={open} aria-haspopup="menu" className="grid size-7 place-items-center rounded hover:bg-neutral-100">
        <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
          <circle cx="12" cy="5" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="12" cy="19" r="1.8" />
        </svg>
      </button>
      {open && (
        <div role="menu" style={style} className="fixed z-50 w-40 rounded-lg bg-neutral-200 p-1.5 shadow-xl">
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

function Modal({ title, subtitle, onClose, children, footer }) {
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
      <div role="dialog" aria-modal="true" aria-labelledby="order-modal-title" className="flex h-full w-full flex-col overflow-y-auto bg-white px-5 pt-8 pb-6 text-left text-ink sm:h-auto sm:max-h-full sm:max-w-[32rem] sm:rounded-sm sm:px-8 sm:pt-9 sm:pb-8">
        <div className="flex items-start justify-between gap-6">
          <div>
            <h2 id="order-modal-title" className="text-lg font-semibold text-black">
              {title}
            </h2>
            {subtitle && <p className="mt-3 text-sm text-neutral-600">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="-mt-1 p-1 text-black transition hover:text-brand">
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
              <path d="M5 5l14 14M19 5 5 19" />
            </svg>
          </button>
        </div>
        <div className="mt-7 flex-1 space-y-6">{children}</div>
        <div className="mt-9 flex justify-end gap-3">{footer}</div>
      </div>
    </div>
  );
}

const Label = ({ htmlFor, children }) => (
  <label htmlFor={htmlFor} className="mb-2.5 block text-sm font-medium text-black">
    {children}
  </label>
);

function BulkStatusModal({ orders, onClose, onDone }) {
  const [status, setStatus] = useState("");
  const [error, setError] = useState(null);
  const [pending, start] = useTransition();
  return (
    <Modal
      title="Bulk Status Update"
      subtitle={`Change the status of ${orders.length} selected ${orders.length === 1 ? "order" : "orders"}.`}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={button}>
            Cancel
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => (status ? start(async () => onDone(await bulkUpdateStatusAction(orders, status))) : setError("Choose a status"))}
            className={primary}
          >
            {pending ? "Saving…" : "Save Order"}
          </button>
        </>
      }
    >
      <div>
        <p className="mb-2.5 text-sm font-medium text-black">New Status</p>
        <SelectField
          name="bulk-status"
          label="New order status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setError(null);
          }}
          options={Object.entries(ORDER_STATUSES).map(([k, v]) => ({ value: k, label: k === "shipping" ? "Shipped" : v.label }))}
          placeholder="Choose the new status"
          error={error}
        />
      </div>
    </Modal>
  );
}

function UpdateOrderModal({ row, may, onClose, onDone }) {
  const [v, setV] = useState({ status: row.status, paymentStatus: row.paymentStatus, courier: row.courier, tracking: row.tracking, note: row.note });
  const [pending, start] = useTransition();
  const set = (k) => (e) => setV((p) => ({ ...p, [k]: e.target.value }));
  return (
    <Modal
      title={`Update Order #${row.id}`}
      subtitle={`${row.customer} · ${row.products}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={button}>
            Cancel
          </button>
          <button type="button" disabled={pending} onClick={() => start(async () => onDone(await updateOrderAction(row.id, v)))} className={primary}>
            {pending ? "Saving…" : "Save Changes"}
          </button>
        </>
      }
    >
      <div className="grid gap-6 sm:grid-cols-2 sm:gap-4">
        <div>
          <p className="mb-2.5 text-sm font-medium text-black">Order Status</p>
          {may.status ? (
            <SelectField name="upd-status" label="Order status" value={v.status} onChange={set("status")} options={Object.entries(ORDER_STATUSES).map(([k, s]) => ({ value: k, label: s.label }))} />
          ) : (
            <p className="text-sm text-neutral-500">{ORDER_STATUSES[row.status].label} (you can&apos;t change status)</p>
          )}
        </div>
        <div>
          <p className="mb-2.5 text-sm font-medium text-black">Payment Status</p>
          {may.edit ? (
            <SelectField name="upd-payment" label="Payment status" value={v.paymentStatus} onChange={set("paymentStatus")} options={Object.entries(PAYMENT_STATUSES).map(([k, label]) => ({ value: k, label }))} />
          ) : (
            <p className="text-sm text-neutral-500">{PAYMENT_STATUSES[row.paymentStatus]}</p>
          )}
        </div>
      </div>
      {may.edit && (
        <>
          <div className="grid gap-6 sm:grid-cols-2 sm:gap-4">
            <div>
              <Label htmlFor="upd-courier">Carrier</Label>
              <input id="upd-courier" value={v.courier} onChange={set("courier")} maxLength={60} className={field} />
            </div>
            <div>
              <Label htmlFor="upd-tracking">Tracking number</Label>
              <input id="upd-tracking" value={v.tracking} onChange={set("tracking")} maxLength={60} className={field} />
            </div>
          </div>
          <div>
            <Label htmlFor="upd-note">Internal note (customers don&apos;t see this)</Label>
            <textarea id="upd-note" value={v.note} onChange={set("note")} maxLength={500} rows={3} className={`${field} h-auto resize-none py-3`} />
          </div>
        </>
      )}
    </Modal>
  );
}

// Admin → Order Management list.
export default function OrdersManager({ rows, stats, filters, customers, dateFilters, page, pages, total, from, may, shippableOrders = [] }) {
  const router = useRouter();
  const [selected, setSelected] = useState([]);
  const [modal, setModal] = useState(null); // { type: "ship" | "bulk" | "update", ... }
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const ids = rows.map((r) => r.id);
  const picked = selected.filter((id) => ids.includes(id));
  const allOn = rows.length > 0 && picked.length === rows.length;
  const shippable = rows.filter((r) => picked.includes(r.id) && r.canShip).map((r) => r.id);

  const buildHref = (change) => {
    const next = { ...filters, page: page > 1 ? String(page) : "", ...change };
    const qs = new URLSearchParams(Object.entries(next).filter(([, v]) => v));
    return `/admin/orders${qs.size ? `?${qs}` : ""}`;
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
    if (key === "ship") setModal({ type: "ship", orders: [row.id] });
    else if (key === "update") setModal({ type: "update", row });
    else if (key === "view") router.push(`/admin/orders/${row.id}`);
  };

  const btn = "grid h-7 min-w-7 place-items-center rounded-sm px-2 text-xs transition";
  return (
    <>
      <div className="flex min-h-16 flex-wrap items-center justify-end gap-2 border-b border-neutral-200 px-4 py-3 sm:px-6 lg:px-9">
        {may.process && (
          <Link href="/admin/orders/new" className={button}>
            <PlusIcon />
            Create New Order
          </Link>
        )}
        {may.status && (
          <>
            <button
              type="button"
              onClick={() => setModal({ type: "ship", orders: shippable })}
              className={button}
            >
              <PlusIcon />
              Start New Shipment{shippable.length > 1 ? ` (${shippable.length})` : ""}
            </button>
            <button
              type="button"
              onClick={() => (picked.length ? setModal({ type: "bulk", orders: picked }) : setToast({ text: "Tick the orders you want to update in the table first, then click Bulk Update Status." }))}
              className={button}
            >
              Bulk Update Status{picked.length > 1 ? ` (${picked.length})` : ""}
            </button>
          </>
        )}
      </div>

      <div className="px-4 pt-7 pb-12 sm:px-6 lg:px-9">
        <h2 className="text-xl font-semibold">Quick Stats</h2>
        <div className="mt-5">{stats}</div>

        <div className="mt-10 flex flex-col gap-3 sm:mt-14 sm:flex-row sm:items-center sm:justify-between">
          <FilterBar filters={filters} customers={customers} dateFilters={dateFilters} buildHref={buildHref} />
          <form action="/admin/orders" role="search" className="flex w-full items-center gap-2 sm:w-auto">
            {["status", "date", "customer", "payment"].map((k) => filters[k] && <input key={k} type="hidden" name={k} value={filters[k]} />)}
            <label htmlFor="order-search" className="sr-only">
              Search orders
            </label>
            <input
              id="order-search"
              name="q"
              type="search"
              defaultValue={filters.q}
              placeholder="Search by Order ID, Customer Name."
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
            <Link href="/admin/orders" className="font-medium text-brand hover:underline">
              Clear search
            </Link>
          </p>
        )}

        <div className="mt-8 overflow-hidden border border-neutral-200 bg-white sm:mt-10">
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[60rem] table-fixed text-left text-xs">
              <colgroup>
                <col className="w-14" />
                <col className="w-[12%]" />
                <col className="w-[22%]" />
                <col className="w-[11%]" />
                <col className="w-[11%]" />
                <col className="w-[12%]" />
                <col className="w-[12%]" />
                <col className="w-[13%]" />
                <col className="w-16" />
              </colgroup>
              <thead className="bg-[#606169] text-white">
                <tr>
                  <th scope="col" className="py-5 pl-5">
                    <Checkbox checked={allOn} indeterminate={picked.length > 0 && !allOn} disabled={!may.status} onChange={() => setSelected(allOn ? [] : ids)} label="Select all orders on this page" />
                  </th>
                  {["Order ID", "Product Name", "Order Date", "Total", "Order Status", "Payment Status", "Shipping Status", "Actions"].map((h) => (
                    <th key={h} scope="col" className="py-5 pr-3 font-normal">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-14 text-center text-sm text-neutral-500">
                      No orders match. Try another search or clear the filters.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => {
                    const on = picked.includes(r.id);
                    const status = ORDER_STATUSES[r.status];
                    return (
                      <tr key={r.id} className={`border-b border-neutral-200 text-neutral-800 ${on ? "bg-brand/5" : ""}`}>
                        <td className="py-5 pl-5 text-neutral-700">
                          {may.status && <Checkbox checked={on} onChange={() => setSelected(on ? picked.filter((x) => x !== r.id) : [...picked, r.id])} label={`Select order ${r.id}`} />}
                        </td>
                        <td className="py-5 pr-3">
                          <Link href={`/admin/orders/${r.id}`} className="hover:text-brand hover:underline">
                            #{r.id}
                          </Link>
                          <span className="mt-1 block truncate text-[10px] text-neutral-500" title={r.customer}>
                            {r.customer}
                          </span>
                        </td>
                        <td className="py-5 pr-4 leading-relaxed">
                          <span className="line-clamp-2" title={r.products}>
                            {r.products}
                          </span>
                        </td>
                        <td className="py-5 pr-3">{r.date}</td>
                        <td className="py-5 pr-3">{naira(r.total)}</td>
                        <td className={`py-5 pr-3 font-semibold ${status.tone}`}>{status.label}</td>
                        <td className="py-5 pr-3">{PAYMENT_STATUSES[r.paymentStatus]}</td>
                        <td className="py-5 pr-3">{r.shipping}</td>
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
            <p>{total ? `Showing ${from}–${from + rows.length - 1} of ${total} orders` : ""}</p>
            {pages > 1 && (
              <nav aria-label="Order pages" className="flex flex-wrap items-center gap-1.5">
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

      {modal?.type === "ship" && <ShipmentModal orders={modal.orders} choices={shippableOrders} onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === "bulk" && <BulkStatusModal orders={modal.orders} onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === "update" && <UpdateOrderModal row={modal.row} may={may} onClose={() => setModal(null)} onDone={done} />}
      {toast && (
        <p role="status" className={`fixed right-4 bottom-4 z-50 max-w-xs rounded-lg px-4 py-3 text-sm text-white shadow-xl ${toast.error ? "bg-red-600" : "bg-ink"}`}>
          {toast.text}
        </p>
      )}
    </>
  );
}
