import Link from "next/link";
import { resolveCategoryLabels, slugify } from "@/data/categories";
import { getCategoryTree, toMenu } from "@/lib/catalog/categories";
import { getProducts } from "@/lib/catalog/store";
import ProductListing from "@/components/shop/ProductListing";
import { productsInCategory, resolveNodes } from "@/lib/catalog/categoryMatch";
import { POPULAR_SEARCHES } from "@/lib/catalog/search";

function NotAvailableYet({ name }) {
  return (
    <section className="mx-auto max-w-xl rounded-2xl bg-white px-6 py-16 text-center shadow-sm">
      <span className="mx-auto grid size-16 place-items-center rounded-full bg-brand/15 text-brand" aria-hidden>
        <svg viewBox="0 0 24 24" className="size-8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3.5 8 12 3.5 20.5 8v8L12 20.5 3.5 16z" />
          <path d="M3.5 8 12 12.5 20.5 8M12 12.5v8" />
        </svg>
      </span>
      <h1 className="mt-5 text-xl font-semibold sm:text-2xl">{name} isn&apos;t available yet</h1>
      <p className="mt-3 text-sm leading-relaxed text-neutral-600">
        We&apos;re stocking up on {name} and it will appear here as soon as it lands. In the meantime, check out these popular gadgets:
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {POPULAR_SEARCHES.map((s) => (
          <Link key={s} href={`/search?q=${encodeURIComponent(s)}`} className="rounded-full border border-neutral-300 px-4 py-2 text-sm transition hover:border-brand hover:text-brand">
            {s}
          </Link>
        ))}
      </div>
      <Link href="/" className="mt-8 inline-flex rounded-xl bg-brand px-6 py-3 text-sm font-bold text-white transition hover:bg-brand-hover">
        Continue shopping
      </Link>
    </section>
  );
}

// Work out which filters to pre-select from the URL.
function initialFilters(segments, products, categories) {
  // Ignore the top-level menu category (e.g. "phones-and-tablets" would otherwise
  // match both "phone" and "tablet"); decide from the group/item segments instead.
  const isMenuCategory = categories.some((c) => slugify(c.name) === segments[0]);
  const path = (isMenuCategory ? segments.slice(1) : segments).join("/");
  const brands = [...new Set(products.map((p) => p.brand))].filter((b) =>
    segments.some((s) => s === slugify(b) || slugify(b).startsWith(s + "-") || s.startsWith(slugify(b)))
  );

  let category = null;
  if (/accessor|airpod|watch|pencil|case|charger|bud|adapter|batter|power-bank|screen-protector/.test(path)) {
    category = "Accessories";
  } else if (/tablet|ipad/.test(path)) {
    category = "Tablets";
  } else if (/phone|iphone|android|pixel|samsung|smartphone|xiaomi|tecno|itel|top-brands/.test(path)) {
    category = "Phones";
  }
  return { category, brands };
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const labels = resolveCategoryLabels(slug, toMenu(await getCategoryTree()));
  return { title: labels.at(-1) ?? "Shop" };
}

export default async function CategoryPage({ params }) {
  const { slug } = await params;
  const tree = await getCategoryTree();
  const menu = toMenu(tree);
  const labels = resolveCategoryLabels(slug, menu);
  const all = await getProducts();
  // A real category from the tree: list exactly its products. Old/unknown links: best guess.
  const nodes = resolveNodes(tree, slug);
  const products = nodes ? productsInCategory(all, nodes) : all;
  const { category, brands } = nodes ? { category: null, brands: [] } : initialFilters(slug, all, menu);
  const name = nodes ? nodes.at(-1).name : null;

  const crumbs = [
    { label: "Home", href: "/" },
    ...labels.map((label, i) => ({
      label,
      href: `/categories/${slug.slice(0, i + 1).join("/")}`,
    })),
  ];

  return (
    <div className="min-h-[85vh] bg-[#f4f4f6] px-4 pt-6 pb-16 text-ink sm:px-8 lg:px-12 xl:px-16">
      <nav aria-label="Breadcrumb" className="mb-6 lg:mb-4">
        <ol className="flex flex-wrap items-center gap-1.5 text-xs">
          {crumbs.map((c, i) => {
            const last = i === crumbs.length - 1;
            return (
              <li key={c.href} className="flex items-center gap-1.5">
                {last ? (
                  <span aria-current="page" className="text-neutral-500">
                    {c.label}
                  </span>
                ) : (
                  <>
                    <Link href={c.href} className="text-brand hover:underline">
                      {c.label}
                    </Link>
                    <span aria-hidden className="text-neutral-400">
                      ›
                    </span>
                  </>
                )}
              </li>
            );
          })}
        </ol>
      </nav>

      {nodes && products.length === 0 ? (
        <NotAvailableYet name={name} />
      ) : (
        /* key resets the filters when navigating between category URLs */
        <ProductListing key={slug.join("/")} products={products} initialCategory={category} initialBrands={brands} heading={name} />
      )}
    </div>
  );
}
