// Which products belong on a /categories/... page.
// The URL is matched against the real category tree (.data/categories.json), and products are
// picked by their saved category path — never guessed from words in the URL, so an empty
// category (e.g. Apple Vision Pro) shows "not available yet" instead of unrelated gadgets.

import { slugify } from "@/data/categories";

const norm = (s) => {
  const x = slugify(String(s ?? ""));
  return x.length > 3 && x.endsWith("s") && !x.endsWith("ss") ? x.slice(0, -1) : x;
};
// "Galaxy Buds3 Pro" -> ["galaxy", "bud", "3", "pro"]
const words = (s) =>
  slugify(String(s ?? ""))
    .split(/-|(?<=[a-z])(?=\d)|(?<=\d)(?=[a-z])/)
    .filter(Boolean)
    .map(norm);

// Finds the tree nodes for URL segments: [top, group?, item?] (null if any segment is unknown).
export function resolveNodes(tree, segments) {
  const nodes = [];
  let level = tree;
  for (const seg of segments) {
    const node = level?.find((n) => (n.slug ?? slugify(n.name)) === seg);
    if (!node) return null;
    nodes.push(node);
    level = node.children;
  }
  return nodes;
}

// A product sits in a category (leaf) when its saved path ends there, or when the category's
// name is a product line its name/brand spells out ("Galaxy Buds", "Apple Watch", "MacBooks").
function inLeaf(p, leafName) {
  const path = (p.categoryPath ?? []).map(norm);
  if (path.slice(1).includes(norm(leafName))) return true;
  // "Android phones" / "Android Tablets": every non-Apple phone or tablet runs Android.
  const leaf = norm(leafName);
  if (leaf === "android-phone" || leaf === "android-tablet") {
    const kind = leaf === "android-phone" ? ["smartphone", "mobile-phone", "phone"] : ["tablet"];
    return !/apple/i.test(p.brand ?? "") && path.slice(1).some((s) => kind.includes(s));
  }
  const have = new Set([...words(p.brand), ...words(p.name)]);
  const need = words(leafName);
  return need.length > 0 && need.every((w) => have.has(w));
}

// nodes = resolveNodes(...) result. Returns the matching products.
export function productsInCategory(products, nodes) {
  const [top, group, item] = nodes;
  // Exact for the main category: "Phones and Tablet" and "Phones and Tablets" are different ones.
  const inTop = (p) => slugify(String(p.categoryPath?.[0] ?? "")) === slugify(top.name);
  return products.filter((p) => {
    if (!inTop(p)) return false;
    if (!group) return true;
    if (item) return inLeaf(p, item.name);
    // A group page: products filed under the group, or under any of its items.
    if (norm(p.categoryPath?.[1]) === norm(group.name)) return true;
    return (group.children ?? []).some((c) => inLeaf(p, c.name));
  });
}
