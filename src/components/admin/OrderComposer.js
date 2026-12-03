"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { createOrderAction } from "@/lib/checkout/adminActions";

const naira = (n) => `₦${Math.round(n ?? 0).toLocaleString("en-NG")}`;
const field =
  "h-11 w-full rounded-md border bg-white px-3.5 text-sm text-ink placeholder:text-xs placeholder:text-neutral-400 outline-none transition focus:ring-2";
const fieldCls = (err) => `${field} ${err ? "border-red-500 focus:ring-red-200" : "border-neutral-200 focus:border-brand focus:ring-brand/20"}`;

const SOURCES = [["phone", "Phone call"], ["whatsapp", "WhatsApp"], ["store", "In store"], ["other", "Other"]];
const METHODS = [["cash", "Cash"], ["bank_transfer", "Bank transfer"], ["pos", "POS"], ["other", "Other"]];

function Card({ title, hint, children }) {
  return (
    <section className="rounded-xl border border-neutral-200 bg-white px-5 py-6 sm:px-6">
      <h2 className="text-sm font-semibold text-ink">{title}</h2>
      {hint && <p className="mt-1 text-xs text-neutral-500">{hint}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

function Field({ id, label, error, hint, children }) {
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-xs font-medium text-neutral-700">
        {label}
      </label>
      {children}
      {error ? <p className="mt-1.5 text-xs text-red-600">{error}</p> : hint ? <p className="mt-1.5 text-xs text-neutral-500">{hint}</p> : null}
    </div>
  );
}

// A row of choices where exactly one is picked (radio buttons that look like chips).
function Choice({ value, onChange, options, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={`h-10 rounded-md border px-4 text-[13px] transition ${value === v ? "border-brand bg-brand/10 font-medium text-ink" : "border-neutral-300 bg-white text-neutral-600 hover:border-ink hover:text-ink"}`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

const matches = (haystack, q) => q.trim().toLowerCase().split(/\s+/).every((w) => haystack.toLowerCase().includes(w));

// Admin "Create New Order": pick or add a customer, add products, choose pickup/delivery and say whether it's paid.
export default function OrderComposer({ products, customers, deliveryFee, countries, discounts }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState(null);
  const [errors, setErrors] = useState({});

  // Customer
  const [mode, setMode] = useState("existing"); // existing | new
  const [customerQuery, setCustomerQuery] = useState("");
  const [customer, setCustomer] = useState(null);
  const [walkIn, setWalkIn] = useState({ firstName: "", lastName: "", phone: "", email: "" });

  // Items: [{ id, color, qty }]
  const [lines, setLines] = useState([]);
  const [productQuery, setProductQuery] = useState("");

  // Delivery, discount, payment, source
  const [shipping, setShipping] = useState("pickup");
  const [where, setWhere] = useState({ country: "Nigeria", company: "", address: "", city: "", state: "" });
  const [code, setCode] = useState("");
  const [paid, setPaid] = useState(false);
  const [method, setMethod] = useState("");
  const [source, setSource] = useState("phone");
  const [note, setNote] = useState("");

  const customerHits = useMemo(
    () => (customerQuery.trim() ? customers.filter((c) => matches(`${c.name} ${c.email} ${c.phone}`, customerQuery)).slice(0, 6) : []),
    [customers, customerQuery]
  );
  const productHits = useMemo(
    () => (productQuery.trim() ? products.filter((p) => matches(`${p.name} ${p.sku} ${p.spec}`, productQuery)).slice(0, 6) : []),
    [products, productQuery]
  );

  const byId = (id) => products.find((p) => p.id === id);
  const detailed = lines.map((l) => ({ ...l, product: byId(l.id) })).filter((l) => l.product);
  const subtotal = detailed.reduce((s, l) => s + l.product.price * l.qty, 0);
  const percent = discounts[code.trim().toUpperCase()] ?? 0;
  const discount = Math.round((subtotal * percent) / 100);
  const delivery = shipping === "delivery" ? deliveryFee : 0;
  const total = subtotal - discount + delivery;

  const addProduct = (p) => {
    if (p.stock === 0) return;
    setLines((cur) => {
      const color = p.colors[0] ?? "";
      const i = cur.findIndex((l) => l.id === p.id && l.color === color);
      if (i >= 0) return cur.map((l, k) => (k === i ? { ...l, qty: Math.min(l.qty + 1, p.stock ?? 99) } : l));
      return [...cur, { id: p.id, color, qty: 1 }];
    });
    setProductQuery("");
    setErrors((e) => ({ ...e, items: undefined }));
  };
  const setLine = (i, patch) => setLines((cur) => cur.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  const removeLine = (i) => setLines((cur) => cur.filter((_, k) => k !== i));

  // Clears a field's red message as soon as it is edited (and the banner once nothing is left to fix).
  const clear = (...keys) =>
    setErrors((cur) => {
      const next = { ...cur };
      for (const k of keys) delete next[k];
      if (!Object.keys(next).length) setError(null);
      return next;
    });

  const submit = (e) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await createOrderAction({
        customerId: mode === "existing" ? customer?.id : undefined,
        customer: mode === "new" ? walkIn : undefined,
        items: lines,
        shipping,
        address: where,
        discountCode: code,
        paid,
        paymentMethod: paid ? method : undefined,
        source,
        note,
      });
      if (res?.errors) {
        setErrors(res.errors);
        setError("Please fix the highlighted fields.");
        return;
      }
      if (res?.error) return setError(res.error);
      router.push(`/admin/orders/${res.id}`);
    });
  };

  const noCustomer = mode === "existing" && !customer;

  return (
    <form onSubmit={submit} noValidate>
      <div className="flex items-center border-b border-neutral-200 px-4 py-4 sm:px-6 lg:px-9">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs">
          <Link href="/admin/orders" className="font-medium text-neutral-700 hover:text-ink hover:underline">
            Order Management
          </Link>
          <svg viewBox="0 0 24 24" className="size-3.5 text-neutral-500" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="m9 6 6 6-6 6" />
          </svg>
          <span aria-current="page" className="font-medium text-brand">
            Create New Order
          </span>
        </nav>
      </div>

      <div className="px-4 pt-8 pb-14 sm:px-6 lg:px-9">
        <h1 className="text-xl font-semibold text-black sm:text-2xl">Create New Order</h1>
        <p className="mt-2 max-w-xl text-sm text-neutral-600">Record a phone, WhatsApp or in-store sale. Prices and stock come from your shop, so they always match.</p>

        <div className="mt-8 grid items-start gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="space-y-5">
            {/* Customer */}
            <Card title="Customer" hint="Pick someone who already has an account, or add a walk-in customer with just a name and phone.">
              <div role="tablist" aria-label="Customer type" className="mb-5 inline-flex rounded-md border border-neutral-200 p-1 text-[13px]">
                {[["existing", "Existing customer"], ["new", "New customer"]].map(([v, t]) => (
                  <button
                    key={v}
                    type="button"
                    role="tab"
                    aria-selected={mode === v}
                    onClick={() => setMode(v)}
                    className={`rounded px-4 py-2 transition ${mode === v ? "bg-ink text-white" : "text-neutral-600 hover:text-ink"}`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              {mode === "existing" ? (
                customer ? (
                  <div className="flex items-center justify-between gap-3 rounded-md border border-brand/40 bg-brand/5 px-4 py-3 text-sm">
                    <span>
                      <span className="block font-medium text-ink">{customer.name}</span>
                      <span className="block text-xs text-neutral-600">
                        {customer.email}
                        {customer.phone && ` · ${customer.phone}`}
                      </span>
                    </span>
                    <button type="button" onClick={() => setCustomer(null)} className="shrink-0 text-xs font-medium text-brand hover:underline">
                      Change
                    </button>
                  </div>
                ) : (
                  <div>
                    <label htmlFor="customer-search" className="mb-2 block text-xs font-medium text-neutral-700">
                      Search by name, email or phone
                    </label>
                    <input id="customer-search" value={customerQuery} onChange={(e) => setCustomerQuery(e.target.value)} placeholder="e.g. Tunde, tunde@gmail.com, 0815…" autoComplete="off" className={fieldCls(false)} />
                    {customerQuery.trim() && (
                      <ul className="mt-2 divide-y divide-neutral-100 overflow-hidden rounded-md border border-neutral-200 text-sm">
                        {customerHits.length ? (
                          customerHits.map((c) => (
                            <li key={c.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  setCustomer(c);
                                  setCustomerQuery("");
                                }}
                                className="block w-full px-4 py-3 text-left transition hover:bg-neutral-50"
                              >
                                <span className="block font-medium text-ink">{c.name}</span>
                                <span className="block text-xs text-neutral-500">
                                  {c.email}
                                  {c.phone && ` · ${c.phone}`}
                                </span>
                              </button>
                            </li>
                          ))
                        ) : (
                          <li className="px-4 py-3 text-xs text-neutral-500">
                            No account matches. Use{" "}
                            <button type="button" onClick={() => setMode("new")} className="font-medium text-brand hover:underline">
                              New customer
                            </button>{" "}
                            instead.
                          </li>
                        )}
                      </ul>
                    )}
                  </div>
                )
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field id="w-first" label="First name" error={errors.firstName}>
                    <input id="w-first" value={walkIn.firstName} onChange={(e) => (setWalkIn({ ...walkIn, firstName: e.target.value }), clear("firstName"))} maxLength={60} autoComplete="off" className={fieldCls(errors.firstName)} />
                  </Field>
                  <Field id="w-last" label="Last name" error={errors.lastName}>
                    <input id="w-last" value={walkIn.lastName} onChange={(e) => (setWalkIn({ ...walkIn, lastName: e.target.value }), clear("lastName"))} maxLength={60} autoComplete="off" className={fieldCls(errors.lastName)} />
                  </Field>
                  <Field id="w-phone" label="Phone number" error={errors.phone}>
                    <input id="w-phone" type="tel" value={walkIn.phone} onChange={(e) => (setWalkIn({ ...walkIn, phone: e.target.value }), clear("phone"))} placeholder="0815 445 2310" maxLength={20} autoComplete="off" className={fieldCls(errors.phone)} />
                  </Field>
                  <Field id="w-email" label="Email (optional)" error={errors.email} hint="Add it to email them a receipt.">
                    <input id="w-email" type="email" value={walkIn.email} onChange={(e) => (setWalkIn({ ...walkIn, email: e.target.value }), clear("email"))} maxLength={254} autoComplete="off" className={fieldCls(errors.email)} />
                  </Field>
                </div>
              )}
            </Card>

            {/* Items */}
            <Card title="Order items" hint="Search for a product and click it to add it.">
              <label htmlFor="product-search" className="sr-only">
                Search products
              </label>
              <input id="product-search" value={productQuery} onChange={(e) => setProductQuery(e.target.value)} placeholder="Search by name or SKU, e.g. Pixel 9, IP15-001" autoComplete="off" className={fieldCls(errors.items)} />
              {errors.items && <p className="mt-1.5 text-xs text-red-600">{errors.items}</p>}
              {productQuery.trim() && (
                <ul className="mt-2 divide-y divide-neutral-100 overflow-hidden rounded-md border border-neutral-200 text-sm">
                  {productHits.length ? (
                    productHits.map((p) => (
                      <li key={p.id}>
                        <button type="button" disabled={p.stock === 0} onClick={() => addProduct(p)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50">
                          <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded bg-neutral-100">
                            {p.image && <img src={p.image} alt="" className="size-full object-contain" loading="lazy" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium text-ink">{p.name}</span>
                            <span className="block truncate text-xs text-neutral-500">
                              {p.sku}
                              {p.stock !== null && ` · ${p.stock === 0 ? "Out of stock" : `${p.stock} in stock`}`}
                            </span>
                          </span>
                          <span className="shrink-0 text-ink">{naira(p.price)}</span>
                        </button>
                      </li>
                    ))
                  ) : (
                    <li className="px-4 py-3 text-xs text-neutral-500">No product matches “{productQuery}”.</li>
                  )}
                </ul>
              )}

              {detailed.length > 0 && (
                <ul className="mt-5 divide-y divide-neutral-200 border-t border-neutral-200">
                  {detailed.map((l, i) => {
                    const p = l.product;
                    const max = p.stock ?? 99;
                    return (
                      <li key={`${l.id}-${l.color}`} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
                        <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded bg-neutral-100">
                          {p.image && <img src={p.image} alt="" className="size-full object-contain" loading="lazy" />}
                        </span>
                        <span className="min-w-0 flex-1 basis-40">
                          <span className="block text-sm font-medium text-ink">{p.name}</span>
                          <span className="block text-xs text-neutral-500">{naira(p.price)} each</span>
                          {p.colors.length > 1 && (
                            <select aria-label={`Colour for ${p.name}`} value={l.color} onChange={(e) => setLine(i, { color: e.target.value })} className="mt-2 h-8 rounded border border-neutral-300 bg-white px-2 text-xs">
                              {p.colors.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          )}
                        </span>
                        <span className="inline-flex items-center rounded-md border border-neutral-300">
                          <button type="button" aria-label={`Fewer ${p.name}`} disabled={l.qty <= 1} onClick={() => setLine(i, { qty: l.qty - 1 })} className="grid size-9 place-items-center text-lg text-neutral-600 transition hover:text-ink disabled:opacity-40">
                            −
                          </button>
                          <span className="w-8 text-center text-sm" aria-live="polite">
                            {l.qty}
                          </span>
                          <button type="button" aria-label={`More ${p.name}`} disabled={l.qty >= max} onClick={() => setLine(i, { qty: l.qty + 1 })} className="grid size-9 place-items-center text-lg text-neutral-600 transition hover:text-ink disabled:opacity-40">
                            +
                          </button>
                        </span>
                        <span className="w-24 text-right text-sm font-medium text-ink">{naira(p.price * l.qty)}</span>
                        <button type="button" onClick={() => removeLine(i)} aria-label={`Remove ${p.name}`} className="p-1 text-neutral-500 transition hover:text-red-600">
                          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                            <path d="M6 6l12 12M18 6 6 18" />
                          </svg>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            {/* Delivery */}
            <Card title="Delivery">
              <Choice label="Delivery method" value={shipping} onChange={setShipping} options={[["pickup", "Pick up in store (Free)"], ["delivery", `Home delivery (${naira(deliveryFee)})`]]} />
              {shipping === "delivery" && (
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <Field id="d-address" label="Street address" error={errors.address}>
                      <input id="d-address" value={where.address} onChange={(e) => (setWhere({ ...where, address: e.target.value }), clear("address"))} maxLength={200} autoComplete="off" className={fieldCls(errors.address)} />
                    </Field>
                  </div>
                  <Field id="d-city" label="City" error={errors.city}>
                    <input id="d-city" value={where.city} onChange={(e) => (setWhere({ ...where, city: e.target.value }), clear("city"))} maxLength={80} autoComplete="off" className={fieldCls(errors.city)} />
                  </Field>
                  <Field id="d-state" label="State" error={errors.state}>
                    <input id="d-state" value={where.state} onChange={(e) => (setWhere({ ...where, state: e.target.value }), clear("state"))} maxLength={80} autoComplete="off" className={fieldCls(errors.state)} />
                  </Field>
                  <Field id="d-country" label="Country" error={errors.country}>
                    <select id="d-country" value={where.country} onChange={(e) => (setWhere({ ...where, country: e.target.value }), clear("country"))} className={fieldCls(errors.country)}>
                      {countries.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </Field>
                  <Field id="d-company" label="Company (optional)">
                    <input id="d-company" value={where.company} onChange={(e) => setWhere({ ...where, company: e.target.value })} maxLength={100} autoComplete="off" className={fieldCls(false)} />
                  </Field>
                </div>
              )}
            </Card>
          </div>

          <div className="space-y-5 lg:sticky lg:top-4">
            <Card title="Order summary">
              <Field id="discount" label="Discount code (optional)" error={errors.discountCode} hint={code.trim() && percent ? `${percent}% off applied` : undefined}>
                <input id="discount" value={code} onChange={(e) => (setCode(e.target.value), clear("discountCode"))} maxLength={40} autoComplete="off" className={`${fieldCls(errors.discountCode)} uppercase placeholder:normal-case`} placeholder="e.g. WELCOME5" />
              </Field>
              <dl className="mt-5 space-y-2.5 border-t border-neutral-200 pt-5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-neutral-600">Subtotal ({detailed.reduce((n, l) => n + l.qty, 0)} {detailed.reduce((n, l) => n + l.qty, 0) === 1 ? "item" : "items"})</dt>
                  <dd>{naira(subtotal)}</dd>
                </div>
                {discount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <dt>Discount</dt>
                    <dd>−{naira(discount)}</dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt className="text-neutral-600">{shipping === "pickup" ? "Pick up" : "Home delivery"}</dt>
                  <dd>{delivery ? naira(delivery) : "Free"}</dd>
                </div>
                <div className="flex justify-between border-t border-neutral-200 pt-3 text-base font-semibold">
                  <dt>Total</dt>
                  <dd>{naira(total)}</dd>
                </div>
              </dl>
            </Card>

            <Card title="Payment">
              <Choice label="Payment" value={paid ? "paid" : "unpaid"} onChange={(v) => setPaid(v === "paid")} options={[["paid", "Customer has paid"], ["unpaid", "Not paid yet"]]} />
              {paid ? (
                <div className="mt-4">
                  <p className="mb-2 text-xs font-medium text-neutral-700">How did they pay?</p>
                  <Choice label="Payment method" value={method} onChange={(v) => (setMethod(v), clear("paymentMethod"))} options={METHODS} />
                  {errors.paymentMethod && <p className="mt-1.5 text-xs text-red-600">{errors.paymentMethod}</p>}
                  <p className="mt-3 text-xs text-neutral-500">The order is marked Approved and Processing, and the items leave stock now.</p>
                </div>
              ) : (
                <p className="mt-4 text-xs text-neutral-500">The order stays Pending. Mark it paid later in Update Order; the items leave stock then. Customers with an account can also pay it online from My Orders.</p>
              )}
            </Card>

            <Card title="Where did this order come from?">
              <Choice label="Order source" value={source} onChange={setSource} options={SOURCES} />
              <div className="mt-4">
                <label htmlFor="note" className="mb-2 block text-xs font-medium text-neutral-700">
                  Note (optional)
                </label>
                <textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} rows={3} placeholder="e.g. Collect after 4pm, wants a screen protector fitted" className={`${fieldCls(false)} h-auto resize-y py-3`} />
              </div>
            </Card>

            {error && (
              <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </p>
            )}
            {noCustomer && !error && <p className="text-xs text-neutral-500">Choose a customer (or add a new one) before creating the order.</p>}

            <div className="flex flex-wrap gap-3">
              <button type="submit" disabled={pending || noCustomer || !detailed.length} className="h-11 flex-1 rounded-md bg-brand px-6 text-sm font-medium text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50">
                {pending ? "Creating order…" : `Create Order · ${naira(total)}`}
              </button>
              <Link href="/admin/orders" className="inline-flex h-11 items-center rounded-md border border-neutral-300 px-5 text-sm text-neutral-700 transition hover:border-ink hover:text-ink">
                Cancel
              </Link>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
