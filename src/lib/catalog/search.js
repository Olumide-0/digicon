// Product search used by the navbar suggestions and the /search page.
// Forgiving on purpose: ignores case, accents and punctuation, splits "pixel9" into "pixel 9",
// understands a few everyday words ("earbuds" → AirPods/Buds), and allows a small typo in
// longer words ("iphnoe", "samsng"). Numbers must match exactly, so "iphone 15" never shows 16.

const SYNONYMS = {
  phone: ["phones", "smartphone", "smartphones", "mobile", "iphone", "pixel", "galaxy"],
  mobile: ["phone", "phones", "smartphone"],
  earbuds: ["airpods", "buds", "earphones"],
  earphones: ["airpods", "buds", "earbuds", "headphones"],
  headphones: ["airpods", "max", "earphones"],
  buds: ["airpods", "earbuds"],
  tablet: ["tablets", "ipad"],
  tab: ["tablet", "ipad"],
  watch: ["watches", "band", "bands"],
  charger: ["chargers", "adapter", "magsafe", "cable"],
  cover: ["case", "cases", "folio"],
  case: ["cases", "cover", "covers", "folio"],
  samsung: ["galaxy"],
  google: ["pixel"],
  apple: ["iphone", "ipad", "airpods"],
};

// "Pixel 9 Pro Fold" -> ["pixel", "9", "pro", "fold"]; "S24" -> ["s24", "s", "24"].
export function tokenize(text) {
  const base = String(text ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[″"']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (!base) return [];
  const out = new Set();
  for (const word of base.split(" ")) {
    out.add(word);
    // Letters and digits stuck together: "pixel9" / "s24" / "13pro".
    const parts = word.split(/(?<=[a-z])(?=\d)|(?<=\d)(?=[a-z])/);
    if (parts.length > 1) parts.forEach((p) => out.add(p));
  }
  return [...out];
}

// Words that say little on their own ("pro", "max"), so they never justify a match by themselves.
const GENERIC = new Set(["pro", "max", "plus", "mini", "ultra", "air", "new", "the", "and", "for", "with"]);

const singular = (w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);

// Levenshtein distance, stopping early past `max`.
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

// How well one search word matches a list of words (0 = not at all).
function wordScore(q, words, isLast) {
  const isNumber = /^\d+$/.test(q);
  let best = 0;
  for (const w of words) {
    if (w === q || singular(w) === singular(q)) return 3;
    if (isLast && w.startsWith(q)) best = Math.max(best, isNumber ? 1.5 : 2); // still typing
    else if (!isNumber && q.length >= 3 && w.startsWith(q)) best = Math.max(best, 1.5);
    else if (!isNumber && !/\d/.test(w) && q.length >= 4) {
      const allowed = q.length >= 7 ? 2 : 1;
      if (distance(q, w, allowed) <= allowed) best = Math.max(best, 1);
    }
  }
  if (!best && SYNONYMS[q]) for (const s of SYNONYMS[q]) if (words.includes(s)) best = Math.max(best, 1.5);
  return best;
}

function fields(p) {
  return {
    name: tokenize(p.name),
    other: tokenize([p.brand, p.color, ...(p.colors ?? []), p.spec, p.category, ...(p.categoryPath ?? []), ...[].concat(p.model ?? []), p.for, p.sku].filter(Boolean).join(" ")),
  };
}

// Score one product for a query (0 = no match). requireAll: every word must match.
function scoreProduct(p, qWords, query, requireAll) {
  const f = fields(p);
  let total = 0;
  let matched = 0;
  qWords.forEach((q, i) => {
    const last = i === qWords.length - 1;
    const inName = wordScore(q, f.name, last);
    const inOther = wordScore(q, f.other, last);
    const s = Math.max(inName * 2, inOther);
    if (s) matched++;
    total += s;
  });
  if (!matched || (requireAll && matched < qWords.length)) return 0;
  const name = p.name.toLowerCase();
  const raw = query.trim().toLowerCase();
  if (name === raw) total += 20;
  else if (name.startsWith(raw)) total += 10;
  else if (name.includes(raw)) total += 5;
  if (p.category !== "Accessories") total += 0.5; // a phone search should list phones before their cases
  // On a tie, the closest (shortest) name wins: "iphone 15" lists iPhone 15 before 15 Pro Max.
  return total + matched * 2 - f.name.length * 0.2;
}

// Returns { results: [...products, best first], related: true if nothing matched every word }.
export function searchProducts(products, query) {
  const qWords = tokenize(query).filter((w, i, all) => !(all.length > 1 && w.length === 1 && /[a-z]/.test(w) && all.some((x) => x !== w && x.startsWith(w))));
  if (!qWords.length) return { results: [], related: false };
  const rank = (requireAll) =>
    products
      .map((p, i) => ({ p, i, s: scoreProduct(p, qWords, query, requireAll) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s || a.i - b.i)
      .map((x) => x.p);
  const exact = rank(true);
  if (exact.length || qWords.length === 1) return { results: exact, related: false };
  // Nothing matched every word. If a real word (e.g. "vision" in "apple vision pro") matches no
  // product at all, the customer wants something we don't sell, so don't pad with look-alikes.
  const all = products.map(fields);
  const unknown = qWords.some((q, i) => !/\d/.test(q) && q.length >= 3 && !GENERIC.has(q) && !all.some((f) => wordScore(q, f.name, i === qWords.length - 1) || wordScore(q, f.other, i === qWords.length - 1)));
  if (unknown) return { results: [], related: false };
  // Otherwise (e.g. a wrong model number, "iphone 151") show the closest products.
  return { results: rank(false), related: true };
}

// Category links for a query, from the shop menu ([{ name, columns: [[{ title, items }]] }]).
export function searchCategories(menu, query, itemHref, slugify) {
  const qWords = tokenize(query);
  if (!qWords.length) return [];
  const hits = [];
  // Every word must appear in the category or its parents ("hp laptops" → Computing › Laptops › HP),
  // and at least one in the category's own name.
  const consider = (label, href, trail) => {
    const own = tokenize(label);
    const words = [...own, ...tokenize(trail)];
    const last = (i) => i === qWords.length - 1;
    const scores = qWords.map((q, i) => wordScore(q, own, last(i)));
    const ok = qWords.every((q, i) => scores[i] || wordScore(q, words, last(i))) && scores.some(Boolean);
    if (ok) hits.push({ label, href, trail, score: scores.reduce((a, b) => a + b, 0) - own.length * 0.1 });
  };
  for (const c of menu) {
    consider(c.name, `/categories/${slugify(c.name)}`, "");
    for (const g of c.columns.flat()) {
      consider(g.title, `/categories/${slugify(c.name)}/${slugify(g.title)}`, c.name);
      for (const item of g.items) consider(item, itemHref(c.name, g.title, item), `${c.name} › ${g.title}`);
    }
  }
  const seen = new Set();
  return hits
    .sort((a, b) => b.score - a.score)
    .filter((h) => !seen.has(h.label.toLowerCase()) && seen.add(h.label.toLowerCase()))
    .slice(0, 4)
    .map((h) => ({ label: h.label, href: h.href, trail: h.trail }));
}

// Shown when the search box is empty.
export const POPULAR_SEARCHES = ["iPhone 16", "AirPods", "Pixel 9", "iPad", "Galaxy S24", "Apple Watch"];
