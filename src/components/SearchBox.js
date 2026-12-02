"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { POPULAR_SEARCHES } from "@/lib/catalog/search";
import { SearchIcon } from "./icons";

const naira = (n) => `₦${Math.round(n).toLocaleString("en-NG")}`;
const RECENT_KEY = "digicon-recent-searches";
const readRecent = () => {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]").slice(0, 5);
  } catch {
    return [];
  }
};
const saveRecent = (q) => {
  try {
    const list = [q, ...readRecent().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 5);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {}
};

// Bold the parts of a product name that match what was typed.
function Highlight({ text, query }) {
  const words = query.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1);
  if (!words.length) return text;
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "ig");
  // split() with a capture group puts the matched parts at the odd positions.
  return text.split(re).map((part, i) => (i % 2 ? <b key={i} className="font-semibold text-ink">{part}</b> : part));
}

// Navbar search with live suggestions. Typing shows matching products (photo, name, price)
// and categories; ↑/↓ + Enter to pick; Enter on the box (or the button) opens all results.
// onNavigate: close the mobile menu after choosing.
export default function SearchBox({ id, className = "", onNavigate }) {
  const router = useRouter();
  const listId = useId();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(null); // { products, total, categories, related } for `data.q`
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);
  const [recent, setRecent] = useState([]);
  const wrapRef = useRef(null);
  const inputRef = useRef(null);

  // Fetch suggestions a moment after typing stops.
  useEffect(() => {
    const term = q.trim();
    if (!term) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      setLoading(true);
      fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((d) => {
          setData({ ...d, q: term });
          setActive(-1);
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 180);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => !wrapRef.current?.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const term = q.trim();
  const showing = term && data?.q === term ? data : null;
  // Everything you can move to with the arrow keys, in order.
  const options = term
    ? [...(showing?.products ?? []).map((p) => ({ href: `/products/${p.id}`, label: p.name })), ...(showing?.categories ?? []).map((c) => ({ href: c.href, label: c.label })), { href: `/search?q=${encodeURIComponent(term)}`, label: `all:${term}` }]
    : [...recent, ...POPULAR_SEARCHES.filter((p) => !recent.some((r) => r.toLowerCase() === p.toLowerCase()))].map((s) => ({ href: `/search?q=${encodeURIComponent(s)}`, label: s, term: s }));

  const go = (href, searchTerm) => {
    if (searchTerm) saveRecent(searchTerm);
    setOpen(false);
    inputRef.current?.blur();
    onNavigate?.();
    router.push(href);
  };
  const submit = (e) => {
    e.preventDefault();
    if (active >= 0 && options[active]) return go(options[active].href, options[active].term ?? (options[active].label.startsWith("all:") ? term : null));
    if (!term) return inputRef.current?.focus();
    go(`/search?q=${encodeURIComponent(term)}`, term);
  };
  const onKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(options.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(-1, i - 1));
    } else if (e.key === "Escape") {
      setOpen(false);
      setActive(-1);
    }
  };
  const optionProps = (i) => ({
    id: `${listId}-${i}`,
    role: "option",
    "aria-selected": i === active,
    onMouseEnter: () => setActive(i),
  });
  const rowCls = (i) => `flex items-center gap-3 rounded-md px-3 py-2 transition ${i === active ? "bg-brand/10" : "hover:bg-neutral-50"}`;

  let idx = -1;
  const next = () => ++idx;

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <form action="/search" role="search" onSubmit={submit} className="flex w-full items-center gap-2">
        <label htmlFor={id} className="sr-only">
          Search products, brands and categories
        </label>
        <div className="relative min-w-0 flex-1">
          <input
            ref={inputRef}
            id={id}
            name="q"
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
              setActive(-1);
            }}
            onFocus={() => {
              setRecent(readRecent());
              setOpen(true);
            }}
            onKeyDown={onKeyDown}
            autoComplete="off"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
            placeholder="search products, brands and categories"
            className="h-10 w-full min-w-0 rounded-md border border-white/80 bg-transparent pr-9 pl-5 text-sm text-white placeholder:text-white/50 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/30 [&::-webkit-search-cancel-button]:hidden"
          />
          {q && (
            <button
              type="button"
              onClick={() => {
                setQ("");
                setActive(-1);
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="absolute top-1/2 right-2.5 grid size-6 -translate-y-1/2 place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-white"
            >
              <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          )}
        </div>
        <button type="submit" aria-label="Search" className="grid h-10 w-14 shrink-0 place-items-center rounded-full bg-brand text-ink transition hover:bg-brand-hover">
          <SearchIcon />
        </button>
      </form>

      {open && (
        <div id={listId} role="listbox" aria-label="Search suggestions" className="absolute top-full right-0 left-0 z-50 mt-2 max-h-[70vh] overflow-y-auto rounded-xl bg-white p-2 text-left text-sm text-neutral-700 shadow-2xl ring-1 ring-black/5">
          {!term ? (
            <>
              {recent.length > 0 && (
                <>
                  <p className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-neutral-400 uppercase">Recent searches</p>
                  {recent.map((s) => {
                    const i = next();
                    return (
                      <Link key={`r-${s}`} href={`/search?q=${encodeURIComponent(s)}`} onClick={(e) => (e.preventDefault(), go(`/search?q=${encodeURIComponent(s)}`, s))} {...optionProps(i)} className={rowCls(i)}>
                        <svg viewBox="0 0 24 24" className="size-4 shrink-0 text-neutral-400" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                          <circle cx="12" cy="12" r="8" />
                          <path d="M12 8v4l2.5 2" />
                        </svg>
                        {s}
                      </Link>
                    );
                  })}
                </>
              )}
              <p className="px-3 pt-3 pb-2 text-[11px] font-semibold tracking-wide text-neutral-400 uppercase">Popular searches</p>
              <div className="flex flex-wrap gap-2 px-3 pb-3">
                {POPULAR_SEARCHES.filter((p) => !recent.some((r) => r.toLowerCase() === p.toLowerCase())).map((s) => {
                  const i = next();
                  return (
                    <Link
                      key={`p-${s}`}
                      href={`/search?q=${encodeURIComponent(s)}`}
                      onClick={(e) => (e.preventDefault(), go(`/search?q=${encodeURIComponent(s)}`, s))}
                      {...optionProps(i)}
                      className={`rounded-full border px-3 py-1.5 text-xs transition ${i === active ? "border-brand bg-brand/10 text-ink" : "border-neutral-200 hover:border-brand"}`}
                    >
                      {s}
                    </Link>
                  );
                })}
              </div>
            </>
          ) : !showing ? (
            <p className="px-3 py-4 text-neutral-500">{loading ? "Searching…" : "Keep typing…"}</p>
          ) : (
            <>
              {showing.related && showing.products.length > 0 && <p className="px-3 pt-2 pb-1 text-xs text-neutral-500">No exact match for “{term}”. You might like:</p>}
              {showing.products.length === 0 ? (
                <div className="px-3 py-5 text-center">
                  {showing.categories.length > 0 ? (
                    <>
                      <p className="font-medium text-ink">“{term}” isn&apos;t in stock yet</p>
                      <p className="mt-1 text-xs text-neutral-500">New arrivals land here first — check the category below, or try another gadget.</p>
                    </>
                  ) : (
                    <>
                      <p className="font-medium text-ink">No gadgets match “{term}”</p>
                      <p className="mt-1 text-xs text-neutral-500">Check the spelling, or try a brand or type, e.g. “iPhone”, “earbuds”, “charger”.</p>
                    </>
                  )}
                </div>
              ) : (
                showing.products.map((p) => {
                  const i = next();
                  return (
                    <Link key={p.id} href={`/products/${p.id}`} onClick={(e) => (e.preventDefault(), go(`/products/${p.id}`, term))} {...optionProps(i)} className={rowCls(i)}>
                      <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-md bg-neutral-100">
                        {/* eslint-disable-next-line @next/next/no-img-element -- small suggestion thumbnail */}
                        <img src={p.image} alt="" className="size-full object-contain" loading="lazy" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-neutral-700">
                          <Highlight text={p.name} query={term} />
                        </span>
                        <span className="block truncate text-[11px] text-neutral-400">{p.spec}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block text-sm font-semibold text-ink">{naira(p.price)}</span>
                        {p.oldPrice && <span className="block text-[10px] text-neutral-400 line-through">{naira(p.oldPrice)}</span>}
                        {p.stock === 0 && <span className="block text-[10px] text-red-600">Out of stock</span>}
                      </span>
                    </Link>
                  );
                })
              )}
              {showing.categories.length > 0 && (
                <>
                  <p className="px-3 pt-3 pb-1 text-[11px] font-semibold tracking-wide text-neutral-400 uppercase">Categories</p>
                  {showing.categories.map((c) => {
                    const i = next();
                    return (
                      <Link key={c.href} href={c.href} onClick={(e) => (e.preventDefault(), go(c.href, term))} {...optionProps(i)} className={rowCls(i)}>
                        <svg viewBox="0 0 24 24" className="size-4 shrink-0 text-brand" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden>
                          <path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2h8a1.5 1.5 0 0 1 1.5 1.5V18a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18Z" />
                        </svg>
                        <span className="min-w-0">
                          <span className="block truncate">{c.label}</span>
                          {c.trail && <span className="block truncate text-[11px] text-neutral-400">{c.trail}</span>}
                        </span>
                      </Link>
                    );
                  })}
                </>
              )}
              {(() => {
                const i = next();
                return (
                  <Link
                    href={`/search?q=${encodeURIComponent(term)}`}
                    onClick={(e) => (e.preventDefault(), go(`/search?q=${encodeURIComponent(term)}`, term))}
                    {...optionProps(i)}
                    className={`mt-1 flex items-center justify-between rounded-md border-t border-neutral-100 px-3 py-3 text-sm font-medium transition ${i === active ? "bg-brand/10 text-ink" : "text-brand hover:bg-neutral-50"}`}
                  >
                    {showing.total ? `See all ${showing.total} ${showing.total === 1 ? "result" : "results"} for “${term}”` : `Search for “${term}”`}
                    <span aria-hidden>→</span>
                  </Link>
                );
              })()}
            </>
          )}
        </div>
      )}
    </div>
  );
}
