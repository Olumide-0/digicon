import Link from "next/link";
import { notFound } from "next/navigation";
import { getProduct, getProducts } from "@/lib/catalog/store";
import { getAdmin } from "@/lib/admin/auth";
import { productInfo } from "@/lib/catalog/info";
import { slugify } from "@/data/categories";
import ProductHero from "@/components/shop/ProductHero";
import ProductSpecs from "@/components/shop/ProductSpecs";
import ProductCard from "@/components/shop/ProductCard";

const root = { label: "Phone and Tablets", href: "/categories/phones-and-tablets" };
const breadcrumbTrail = {
  Phones: [
    root,
    { label: "Mobile Phones", href: "/categories/phones-and-tablets/mobile-phone" },
    { label: "Smartphones", href: "/categories/phones-and-tablets/top-smartphones/smartphones" },
  ],
  Tablets: [root, { label: "Tablets", href: "/categories/phones-and-tablets/tablets" }],
  Accessories: [root, { label: "Accessories", href: "/categories/phones-and-tablets/accessories" }],
};

// "₦ 880,000" style used on the product page.
const formatPrice = (n) => `₦ ${n.toLocaleString("en-NG")}`;

function stockLabel(stock, inStock) {
  if (stock === 0 || inStock === false) return { text: "Out of stock", low: true };
  if (typeof stock === "number" && stock <= 10)
    return { text: `${stock} ${stock === 1 ? "unit" : "units"} left`, low: true };
  return { text: "In stock", low: false };
}

function Chevron() {
  return (
    <svg viewBox="0 0 24 24" className="size-3.5 text-neutral-700" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

// Drafts (e.g. a duplicated product not published yet) can be previewed by admins only.
const findProduct = async (id) => (await getProduct(id)) ?? (await getProduct(id, { includeDrafts: Boolean(await getAdmin()) }));

export async function generateMetadata({ params }) {
  const { id } = await params;
  const p = await findProduct(id);
  return p ? { title: p.name, description: `${p.name} — ${p.spec}` } : {};
}

export default async function ProductPage({ params }) {
  const { id } = await params;
  const product = await findProduct(id);
  if (!product) notFound();

  // Products added in the admin carry their own photos, specs and description.
  const details = productInfo(product);
  // Breadcrumb: the admin-chosen category path, or the fixed trail for the sample catalogue.
  const trail =
    product.source === "admin" || !breadcrumbTrail[product.category]
      ? (product.categoryPath ?? []).map((label, i, all) => ({ label, href: `/categories/${all.slice(0, i + 1).map(slugify).join("/")}` }))
      : breadcrumbTrail[product.category];
  const products = await getProducts();
  // Each colour has its own photos; fall back to the product's main photo.
  const variants = details.variants ?? [{ color: product.color, images: [product.image] }];
  const stock = stockLabel(product.stock, product.inStock);
  const available = stock.text !== "Out of stock";

  // Same category first, then anything else, up to 6.
  const related = [
    ...products.filter((p) => p.category === product.category && p.id !== id),
    ...products.filter((p) => p.category !== product.category),
  ].slice(0, 6);

  return (
    <div className="bg-white px-4 pt-6 pb-16 text-ink sm:px-8 sm:pt-10 lg:px-12 xl:px-16">
      {/* Only admins can open a draft, so only they ever see this. */}
      {product.status === "draft" && (
        <p role="status" className="mb-5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <b>Draft preview:</b> only admins can see this page. Customers get “page not found” until you publish it from
          Products Mgt.
        </p>
      )}
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[10px] sm:gap-x-3 sm:text-xs">
          {[{ label: "Home", href: "/" }, ...trail].map((c) => (
            <li key={c.href} className="flex items-center gap-1.5 sm:gap-3">
              <Link href={c.href} className="text-brand hover:underline">
                {c.label}
              </Link>
              <Chevron />
            </li>
          ))}
          <li aria-current="page" className="text-neutral-700">
            {product.name}
          </li>
        </ol>
      </nav>

      {/* Top: gallery + purchase panel (colour swatches swap the photos) */}
      <ProductHero
        id={product.id}
        name={product.name}
        spec={product.spec}
        priceLabel={formatPrice(product.price)}
        oldPriceLabel={product.oldPrice ? formatPrice(product.oldPrice) : undefined}
        discount={product.deal}
        stock={stock}
        available={available}
        maxQty={typeof product.stock === "number" ? Math.max(1, product.stock) : 10}
        description={details.description || `${product.name} — ${product.spec}.`}
        variants={variants}
        initialColor={product.color}
      />

      {/* Specifications */}
      {details.specs && Object.keys(details.specs).length > 0 && (
        <div className="mt-14">
          <ProductSpecs specs={details.specs} />
        </div>
      )}

      {/* Related */}
      <section aria-labelledby="related-title" className="mt-16">
        <h2 id="related-title" className="text-center text-xl font-semibold tracking-tight sm:text-2xl">
          Gadgets you Might Like
        </h2>
        <div className="mx-auto mt-8 grid max-w-5xl gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {related.map((p) => (
            <ProductCard key={p.id} {...p} />
          ))}
        </div>
      </section>
    </div>
  );
}
