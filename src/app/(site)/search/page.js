import Link from "next/link";
import { getProducts } from "@/lib/catalog/store";
import { getCategoryTree, toMenu } from "@/lib/catalog/categories";
import { POPULAR_SEARCHES, searchCategories, searchProducts } from "@/lib/catalog/search";
import { itemHref, slugify } from "@/data/categories";
import ProductCard from "@/components/shop/ProductCard";

export async function generateMetadata({ searchParams }) {
  const { q } = await searchParams;
  return { title: typeof q === "string" && q.trim() ? `Search: ${q.trim().slice(0, 60)}` : "Search" };
}

const SORTS = [
  ["", "Best match"],
  ["price-asc", "Price: low to high"],
  ["price-desc", "Price: high to low"],
  ["name", "Name: A–Z"],
];
const PAGE_SIZE = 12;

// Search results: /search?q=iphone&sort=price-asc&page=2
export default async function SearchPage({ searchParams }) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";
  const sort = SORTS.some(([k]) => k === params.sort) ? params.sort : "";
  const [products, tree] = await Promise.all([getProducts(), getCategoryTree()]);
  const { results, related } = q ? searchProducts(products, q) : { results: [], related: false };
  const categories = q && !related ? searchCategories(toMenu(tree), q, itemHref, slugify) : [];

  const sorted = [...results];
  if (sort === "price-asc") sorted.sort((a, b) => a.price - b.price);
  if (sort === "price-desc") sorted.sort((a, b) => b.price - a.price);
  if (sort === "name") sorted.sort((a, b) => a.name.localeCompare(b.name));
  const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, Number(params.page) || 1), pages);
  const shown = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const href = (change) => {
    const qs = new URLSearchParams(Object.entries({ q, sort, ...change }).filter(([, v]) => v));
    return `/search?${qs}`;
  };

  return (
    <div className="min-h-[70vh] bg-[#f4f4f6] px-4 pt-6 pb-16 text-ink sm:px-8 lg:px-12 xl:px-16">
      <nav aria-label="Breadcrumb" className="mb-6">
        <ol className="flex flex-wrap items-center gap-1.5 text-xs">
          <li className="flex items-center gap-1.5">
            <Link href="/" className="text-brand hover:underline">
              Home
            </Link>
            <span aria-hidden className="text-neutral-400">
              ›
            </span>
          </li>
          <li aria-current="page" className="text-neutral-500">
            Search
          </li>
        </ol>
      </nav>

      {!q ? (
        <div className="mx-auto max-w-xl py-16 text-center">
          <h1 className="text-2xl font-bold">What are you looking for?</h1>
          <p className="mt-3 text-sm text-neutral-600">Type a gadget, brand or category in the search bar above, or try one of these:</p>
          <Popular />
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-xl font-semibold sm:text-2xl">
                {related ? (
                  <>No exact match for “{q}”</>
                ) : results.length === 0 ? (
                  <>No results for “{q}”</>
                ) : (
                  <>
                    {results.length} {results.length === 1 ? "result" : "results"} for “{q}”
                  </>
                )}
              </h1>
              {related && results.length > 0 && <p className="mt-2 text-sm text-neutral-600">Here are the closest gadgets we have:</p>}
            </div>
            {results.length > 1 && (
              <nav aria-label="Sort results" className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-neutral-500">Sort:</span>
                {SORTS.map(([k, label]) => (
                  <Link
                    key={k || "best"}
                    href={href({ sort: k, page: "" })}
                    aria-current={sort === k ? "true" : undefined}
                    className={`rounded-full border px-3 py-1.5 transition ${sort === k ? "border-brand bg-brand text-white" : "border-neutral-300 bg-white hover:border-ink"}`}
                  >
                    {label}
                  </Link>
                ))}
              </nav>
            )}
          </div>

          {categories.length > 0 && (
            <div className="mt-5 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-neutral-500">Browse:</span>
              {categories.map((c) => (
                <Link key={c.href} href={c.href} className="rounded-full bg-white px-3 py-1.5 text-ink shadow-sm transition hover:text-brand">
                  {c.label}
                </Link>
              ))}
            </div>
          )}

          {results.length === 0 ? (
            <div className="mx-auto max-w-xl py-16 text-center">
              <span className="mx-auto grid size-16 place-items-center rounded-full bg-brand/15 text-brand" aria-hidden>
                <svg viewBox="0 0 24 24" className="size-8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <circle cx="11" cy="11" r="6.5" />
                  <path d="m16 16 4 4M8.5 11h5" />
                </svg>
              </span>
              {categories.length > 0 ? (
                <>
                  <h2 className="mt-5 text-lg font-semibold">“{q}” isn&apos;t in stock yet</h2>
                  <p className="mt-2 text-sm text-neutral-600">Check the category above for new arrivals, or try one of these popular gadgets:</p>
                </>
              ) : (
                <>
                  <h2 className="mt-5 text-lg font-semibold">We couldn&apos;t find “{q}”</h2>
                  <p className="mt-2 text-sm text-neutral-600">Check the spelling, use fewer words, or try a brand or type of gadget. Popular right now:</p>
                </>
              )}
              <Popular />
            </div>
          ) : (
            <>
              <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {shown.map((p) => (
                  <ProductCard key={p.id} {...p} />
                ))}
              </div>
              {pages > 1 && (
                <nav aria-label="Result pages" className="mt-10 flex flex-wrap items-center justify-center gap-1.5">
                  {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
                    <Link
                      key={p}
                      href={href({ page: p > 1 ? String(p) : "" })}
                      aria-current={p === page ? "page" : undefined}
                      className={`grid h-8 min-w-8 place-items-center rounded-md px-2 text-sm transition ${p === page ? "bg-brand font-semibold text-white" : "border border-neutral-300 bg-white hover:border-ink"}`}
                    >
                      {p}
                    </Link>
                  ))}
                </nav>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

function Popular() {
  return (
    <div className="mt-6 flex flex-wrap justify-center gap-2">
      {POPULAR_SEARCHES.map((s) => (
        <Link key={s} href={`/search?q=${encodeURIComponent(s)}`} className="rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm transition hover:border-brand hover:text-brand">
          {s}
        </Link>
      ))}
    </div>
  );
}
