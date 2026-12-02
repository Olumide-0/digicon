"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { setCustomerStatusAction } from "@/lib/customers/actions";
import useFloatingMenu from "./useFloatingMenu";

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
function PopList({ items, current, onPick, hrefFor }) {
  return (
    <div className="absolute top-full left-0 z-30 mt-2 w-40 rounded-lg bg-neutral-200 p-1.5 shadow-xl">
      {items.map(([value, label]) => {
        const on = current === value;
        const cls = `block w-full rounded-md px-3 py-2 text-left text-[11px] transition ${on ? "bg-white font-medium text-ink shadow-sm" : "text-neutral-600 hover:bg-white/70"}`;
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

// "Filter by ⌄" → Status / Customer I.D / Sign up Date → value.
function FilterBar({ filters, signupFilters, buildHref }) {
  const categories = [
    ["status", "Status", [["", "All"], ["active", "Active"], ["inactive", "Inactive"]]],
    ["sort", "Customer I.D", [["", "Newest sign-ups first"], ["id-asc", "CUST001 upwards"], ["id-desc", "Highest ID first"]]],
    ["signup", "Sign up Date", [["", "Any time"], ...signupFilters]],
  ];
  const [cat, setCat] = useState(categories.find(([k]) => filters[k])?.[0] ?? null);
  const [open, setOpen] = useState(null);
  const ref = useOutside(Boolean(open), () => setOpen(null));
  const current = categories.find(([k]) => k === cat);
  const active = categories.filter(([k]) => filters[k]).length;
  return (
    <div ref={ref} className="flex flex-wrap items-center gap-3">
      <div className="relative">
        <button type="button" onClick={() => setOpen(open === "cat" ? null : "cat")} aria-expanded={open === "cat"} className="inline-flex h-10 items-center gap-3 rounded-md bg-black px-4 text-xs font-medium text-white transition hover:bg-ink">
          {current ? current[1] : "Filter by"}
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
          <button type="button" onClick={() => setOpen(open === "value" ? null : "value")} aria-expanded={open === "value"} className="inline-flex h-10 max-w-52 items-center gap-2 rounded-md px-2 text-xs font-medium text-ink hover:bg-neutral-100">
            <span className="truncate">{current[2].find(([v]) => v === (filters[cat] ?? ""))?.[1]}</span>
            <Chevron open={open === "value"} />
          </button>
          {open === "value" && <PopList items={current[2]} current={filters[cat] ?? ""} hrefFor={(v) => buildHref({ [cat]: v, page: "" })} onPick={() => setOpen(null)} />}
        </div>
      )}
      {active > 0 && (
        <Link href="/admin/customers" className="text-xs font-medium text-brand hover:underline">
          Clear filters
        </Link>
      )}
    </div>
  );
}

function RowMenu({ row, may, onPick }) {
  const { open, setOpen, toggle, ref, style } = useFloatingMenu();
  const items = [["orders", `View orders (${row.orders})`], may.edit && (row.status === "active" ? ["deactivate", "Deactivate account"] : ["activate", "Activate account"])].filter(Boolean);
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
        <div role="menu" style={style} className="fixed z-50 w-44 rounded-lg bg-neutral-200 p-1.5 shadow-xl">
          {items.map(([key, label], i) => (
            <button
              key={key}
              role="menuitem"
              type="button"
              onClick={() => {
                setOpen(false);
                onPick(key, row);
              }}
              className={`block w-full rounded-md px-3 py-2 text-center text-[11px] transition ${i === 0 ? "bg-white font-medium text-ink shadow-sm" : key === "deactivate" ? "text-red-600 hover:bg-white/70" : "text-neutral-600 hover:bg-white/70"}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Confirm({ title, children, action, onCancel, onConfirm, pending }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onCancel();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onCancel]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-800/55 p-4 backdrop-blur-[2px]">
      <div role="alertdialog" aria-modal="true" aria-labelledby="cust-confirm-title" className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
        <h2 id="cust-confirm-title" className="text-lg font-semibold text-red-600">
          {title}
        </h2>
        <p className="mt-4 text-sm leading-relaxed text-ink">{children}</p>
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onCancel} className="h-10 rounded-md border border-neutral-300 px-4 text-sm text-neutral-600 hover:border-ink">
            Cancel
          </button>
          <button type="button" onClick={onConfirm} disabled={pending} className="h-10 rounded-md bg-red-600 px-4 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60">
            {pending ? "Working…" : action}
          </button>
        </div>
      </div>
    </div>
  );
}

// Admin → Customer Management list.
export default function CustomersManager({ rows, stats, filters, signupFilters, page, pages, total, from, may }) {
  const router = useRouter();
  const [selected, setSelected] = useState([]);
  const [confirm, setConfirm] = useState(null);
  const [toast, setToast] = useState(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const ids = rows.map((r) => r.id);
  const picked = selected.filter((id) => ids.includes(id));
  const allOn = rows.length > 0 && picked.length === rows.length;

  const buildHref = (change) => {
    const next = { ...filters, page: page > 1 ? String(page) : "", ...change };
    const qs = new URLSearchParams(Object.entries(next).filter(([, v]) => v));
    return `/admin/customers${qs.size ? `?${qs}` : ""}`;
  };
  const run = (list, status) =>
    start(async () => {
      const res = await setCustomerStatusAction(list, status);
      setToast(res.error ? { error: true, text: res.error } : { text: res.message });
      setConfirm(null);
      if (!res.error) setSelected([]);
      router.refresh();
    });
  const onPick = (key, row) => {
    if (key === "orders") router.push(`/admin/orders?customer=${row.id}`);
    else if (key === "deactivate") setConfirm({ list: [row.id], names: [row.name] });
    else if (key === "activate") run([row.id], "active");
  };

  const btn = "grid h-7 min-w-7 place-items-center rounded-sm px-2 text-xs transition";
  const small = "inline-flex h-9 items-center rounded-md border border-neutral-300 bg-white px-3 text-xs text-neutral-600 transition hover:border-ink hover:text-ink";
  return (
    <>
      <div className="px-4 pt-7 pb-12 sm:px-6 lg:px-9">
        <h2 className="text-xl font-semibold">Quick Stats</h2>
        <div className="mt-5">{stats}</div>

        <div className="mt-10 flex flex-col gap-3 sm:mt-14 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <FilterBar filters={filters} signupFilters={signupFilters} buildHref={buildHref} />
            {may.edit && picked.length > 0 && (
              <>
                <span className="ml-1 text-xs text-neutral-600">{picked.length} selected:</span>
                <button type="button" disabled={pending} onClick={() => run(picked, "active")} className={small}>
                  Activate
                </button>
                <button type="button" disabled={pending} onClick={() => setConfirm({ list: picked, names: rows.filter((r) => picked.includes(r.id)).map((r) => r.name) })} className={`${small} text-red-600`}>
                  Deactivate
                </button>
              </>
            )}
          </div>
          <form action="/admin/customers" role="search" className="flex w-full items-center gap-2 sm:w-auto">
            {["status", "signup", "sort"].map((k) => filters[k] && <input key={k} type="hidden" name={k} value={filters[k]} />)}
            <label htmlFor="cust-search" className="sr-only">
              Search customers
            </label>
            <input
              id="cust-search"
              name="q"
              type="search"
              defaultValue={filters.q}
              placeholder="Search by customer name or customer Id"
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
            <Link href="/admin/customers" className="font-medium text-brand hover:underline">
              Clear search
            </Link>
          </p>
        )}

        <div className="mt-8 overflow-hidden border border-neutral-200 bg-white sm:mt-10">
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[56rem] table-fixed text-left text-xs">
              <colgroup>
                <col className="w-14" />
                <col className="w-[12%]" />
                <col className="w-[18%]" />
                <col className="w-[24%]" />
                <col className="w-[10%]" />
                <col className="w-[13%]" />
                <col className="w-[15%]" />
                <col className="w-12" />
              </colgroup>
              <thead className="bg-[#606169] text-white">
                <tr>
                  <th scope="col" className="py-5 pl-5">
                    <Checkbox checked={allOn} indeterminate={picked.length > 0 && !allOn} disabled={!may.edit} onChange={() => setSelected(allOn ? [] : ids)} label="Select all customers on this page" />
                  </th>
                  {["Customer ID", "Customer Name", "Email Address", "Status", "Signup Date", "Last Login"].map((h) => (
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
                    <td colSpan={8} className="py-14 text-center text-sm text-neutral-500">
                      No customers match. Try another search or clear the filters.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => {
                    const on = picked.includes(r.id);
                    return (
                      <tr key={r.id} className={`border-b border-neutral-200 text-neutral-800 ${on ? "bg-brand/5" : ""}`}>
                        <td className="py-5 pl-5 text-neutral-700">{may.edit && <Checkbox checked={on} onChange={() => setSelected(on ? picked.filter((x) => x !== r.id) : [...picked, r.id])} label={`Select ${r.name}`} />}</td>
                        <td className="py-5 pr-3">{r.custId}</td>
                        <td className="truncate py-5 pr-3" title={r.name}>
                          {r.name}
                        </td>
                        <td className="truncate py-5 pr-3" title={r.email}>
                          {r.email}
                        </td>
                        <td className={`py-5 pr-3 font-semibold ${r.status === "active" ? "text-green-600" : "text-red-600"}`}>{r.status === "active" ? "Active" : "Inactive"}</td>
                        <td className="py-5 pr-3">{r.signup}</td>
                        <td className="py-5 pr-3">
                          <span className="font-semibold text-ink">{r.lastLogin.day}</span> {r.lastLogin.time}
                        </td>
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
            <p>{total ? `Showing ${from}–${from + rows.length - 1} of ${total} customers` : ""}</p>
            {pages > 1 && (
              <nav aria-label="Customer pages" className="flex flex-wrap items-center gap-1.5">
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

      {confirm && (
        <Confirm title="Deactivate account" action="Yes, deactivate" pending={pending} onCancel={() => setConfirm(null)} onConfirm={() => run(confirm.list, "inactive")}>
          Deactivate <span className="text-red-600">{confirm.names.length === 1 ? confirm.names[0] : `${confirm.names.length} customers`}</span>? They won&apos;t be able to sign in or place orders until you activate them again. Their order history is kept.
        </Confirm>
      )}
      {toast && (
        <p role="status" className={`fixed right-4 bottom-4 z-50 max-w-xs rounded-lg px-4 py-3 text-sm text-white shadow-xl ${toast.error ? "bg-red-600" : "bg-ink"}`}>
          {toast.text}
        </p>
      )}
    </>
  );
}
