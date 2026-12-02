import { getProducts } from "@/lib/catalog/store";
import { getCategoryTree, toMenu } from "@/lib/catalog/categories";
import { searchCategories, searchProducts } from "@/lib/catalog/search";
import { itemHref, slugify } from "@/data/categories";

// Navbar suggestions: GET /api/search?q=iphone → { products (top 6), total, categories, related }.
export async function GET(request) {
  const q = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 80);
  if (!q.trim()) return Response.json({ products: [], total: 0, categories: [], related: false });
  const [products, tree] = await Promise.all([getProducts(), getCategoryTree()]);
  const { results, related } = searchProducts(products, q);
  return Response.json(
    {
      products: results.slice(0, 6).map((p) => ({ id: p.id, name: p.name, spec: p.spec, price: p.price, oldPrice: p.oldPrice ?? null, image: p.image, stock: typeof p.stock === "number" ? p.stock : null })),
      total: results.length,
      categories: related ? [] : searchCategories(toMenu(tree), q, itemHref, slugify),
      related,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
