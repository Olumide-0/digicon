"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { bulkUpdateStatusAction } from "@/lib/checkout/adminActions";
import ShipmentModal from "./ShipmentModal";

const naira = (n) => `₦${Number(n ?? 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Card({ title, children, className = "" }) {
  return (
    <section className={`rounded-xl border border-neutral-200 bg-white ${className}`}>
      <h2 className="px-5 pt-6 text-sm font-semibold text-ink sm:px-6">{title}</h2>
      {children}
    </section>
  );
}

const PAYMENT_BADGE = {
  paid: ["Payment Approved", "bg-green-100 text-green-700"],
  pending: ["Payment Pending", "bg-amber-100 text-amber-800"],
  failed: ["Payment Failed", "bg-red-100 text-red-700"],
  refunded: ["Refunded", "bg-neutral-200 text-neutral-700"],
};
const STATUS_BADGE = {
  shipping: ["In transit", "bg-brand/15 text-brand", true],
  delivered: ["Delivered", "bg-green-100 text-green-700", false],
  cancelled: ["Cancelled", "bg-neutral-200 text-neutral-700", false],
  processing: ["Processing", "bg-purple-100 text-purple-700", false],
};

function Truck() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2.5 6.5h11v9h-11ZM13.5 9.5h4l3 3v3h-7" />
      <circle cx="6.5" cy="17" r="1.6" />
      <circle cx="17" cy="17" r="1.6" />
    </svg>
  );
}

function StepIcon({ state }) {
  const tone = state === "done" ? "bg-green-500" : state === "current" ? "bg-brand" : "bg-neutral-300";
  return (
    <span className={`relative z-10 grid size-8 place-items-center rounded-full text-white ${tone}`} aria-hidden>
      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 8.5 12 4l8 4.5v7L12 20l-8-4.5ZM4 8.5l8 4.5 8-4.5M12 13v7" />
      </svg>
    </span>
  );
}

// Admin "Order information": items, customer, summary and (once shipped) the shipment timeline.
export default function OrderDetailView({ order, may }) {
  const router = useRouter();
  const [shipping, setShipping] = useState(false);
  const [toast, setToast] = useState(null);
  const [pending, start] = useTransition();
  const s = order.shipment;

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const markDelivered = () =>
    start(async () => {
      const res = await bulkUpdateStatusAction([order.id], "delivered");
      setToast(res.error ? { error: true, text: res.error } : { text: "Marked as delivered." });
      router.refresh();
    });

  // Order Placed → Shipped → In Transit → Delivered
  const stage = { pending: 0, processing: 0, shipping: 2, delivered: 4, cancelled: 0 }[order.status];
  const steps = [
    ["Order Placed", s.placedAt],
    ["Shipped", s.shippedAt ?? "—"],
    ["In Transit", order.status === "delivered" ? "Completed" : s.expectedShort ? `Expected ${s.expectedShort}` : "On the way"],
    ["Delivered", s.deliveredAt ?? "Not Delivered"],
  ];
  const stateOf = (i) => (i < stage ? "done" : i === stage ? "current" : "todo");
  const showShipment = order.status === "shipping" || order.status === "delivered";
  const [payLabel, payTone] = PAYMENT_BADGE[order.paymentStatus] ?? [order.paymentLabel, "bg-neutral-200 text-neutral-700"];
  const statusBadge = STATUS_BADGE[order.status];

  return (
    <>
      <div className="flex items-center border-b border-neutral-200 px-4 py-4 sm:px-6 lg:px-9">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs">
          <Link href="/admin/orders" className="font-medium text-neutral-700 hover:text-ink hover:underline">
            Order Management
          </Link>
          <svg viewBox="0 0 24 24" className="size-3.5 text-neutral-500" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="m9 6 6 6-6 6" />
          </svg>
          <span aria-current="page" className="font-medium text-brand">
            Order information
          </span>
        </nav>
      </div>

      <div className="px-4 pt-8 pb-14 sm:px-6 lg:px-9">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold text-black sm:text-2xl">Order ID : {order.id}</h1>
          {statusBadge && (
            <span className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${statusBadge[1]}`}>
              {statusBadge[2] && <Truck />}
              {statusBadge[0]}
            </span>
          )}
          <span className={`rounded-md px-3 py-1.5 text-xs font-medium ${payTone}`}>{payLabel}</span>
        </div>
        <p className="mt-3 text-sm font-medium text-ink">{order.placed}</p>
        {order.payment && (
          <p className="mt-1 text-xs text-neutral-600">
            {order.payment.paidAt && <>Paid {order.payment.paidAt}{order.payment.channel && ` by ${order.payment.channel}`} · </>}
            Paystack reference: <span className="font-mono text-ink">{order.payment.reference}</span>
          </p>
        )}

        <div className="mt-8 grid items-start gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="space-y-5">
            {/* Order Items */}
            <Card title="Order Items" className="overflow-hidden">
              <div className="px-5 pt-6 sm:px-6">
                <div className="grid grid-cols-[minmax(0,1fr)_5rem_7rem] gap-3 border-b-2 border-neutral-200 pb-3 text-xs font-medium text-ink">
                  <span>Product Detail</span>
                  <span className="text-center">Units</span>
                  <span className="text-right">Price</span>
                </div>
                <ul className="divide-y divide-neutral-100">
                  {order.items.map((it) => (
                    <li key={`${it.id}-${it.color}`} className="grid grid-cols-[minmax(0,1fr)_5rem_7rem] items-start gap-3 py-5">
                      <div className="flex min-w-0 gap-3">
                        <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-md bg-neutral-50">
                          {it.image ? (
                            // eslint-disable-next-line @next/next/no-img-element -- product photo (local or uploaded)
                            <img src={it.image} alt="" className="size-full object-contain" />
                          ) : (
                            <span className="text-lg font-semibold text-neutral-300">{it.name[0]}</span>
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="text-[11px] text-neutral-500">Order Item</p>
                          {it.inShop ? (
                            <Link href={`/admin/products/${it.id}`} className="mt-0.5 block truncate text-sm font-medium text-ink hover:text-brand hover:underline">
                              {it.name}
                            </Link>
                          ) : (
                            <p className="mt-0.5 truncate text-sm font-medium text-ink">{it.name}</p>
                          )}
                          <p className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-ink">
                            {it.spec && <span>{it.spec.split(" • ").at(-1)}</span>}
                            {it.color && <span>{it.color}</span>}
                          </p>
                        </div>
                      </div>
                      <span className="mx-auto mt-4 rounded bg-green-500 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-white">
                        {it.qty} {it.qty === 1 ? "unit" : "units"}
                      </span>
                      <span className="mt-4 text-right text-sm text-ink">
                        {naira(it.lineTotal)}
                        {it.qty > 1 && <span className="block text-[10px] text-neutral-500">{naira(it.unitPrice)} each</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              {order.canShip && may.status && (
                <div className="mt-6 flex justify-end bg-neutral-100 px-5 py-4 sm:px-6">
                  <button type="button" onClick={() => setShipping(true)} className="h-10 rounded-md bg-brand px-4 text-[13px] font-medium text-white transition hover:bg-brand-hover">
                    Start Shipment
                  </button>
                </div>
              )}
              {!showShipment && !order.canShip && <div className="h-6" />}
            </Card>

            {/* Shipment Status (after shipping) */}
            {showShipment && (
              <Card title="Shipment Status">
                <div className="px-5 pt-6 pb-6 sm:px-6">
                  <div className="flex flex-wrap gap-x-10 gap-y-3 text-xs">
                    <div>
                      <p className="font-medium text-ink">Tracking Number</p>
                      <p className="mt-2 text-neutral-500">{s.tracking || "Not added"}</p>
                    </div>
                    {s.carrier && (
                      <div>
                        <p className="font-medium text-ink">Carrier</p>
                        <p className="mt-2 text-neutral-500">{s.carrier}</p>
                      </div>
                    )}
                  </div>

                  <ol className="relative mt-8 grid grid-cols-4 text-center">
                    {steps.map(([label, when], i) => (
                      <li key={label} className="relative flex flex-col items-center">
                        {i > 0 && <span aria-hidden className={`absolute top-4 right-1/2 h-0.5 w-full ${i <= stage ? "bg-brand" : "bg-neutral-700"}`} />}
                        <StepIcon state={stateOf(i)} />
                        <span className="mt-3 text-[11px] font-medium text-ink">{label}</span>
                        <span className="mt-1.5 text-[10px] text-neutral-500">{when}</span>
                        <span className="sr-only">{stateOf(i) === "done" ? "done" : stateOf(i) === "current" ? "current step" : "not yet"}</span>
                      </li>
                    ))}
                  </ol>

                  <div className="mt-8 rounded-lg border border-neutral-200 px-4 py-4 text-xs">
                    <p className="font-medium text-ink">{order.status === "delivered" ? "Package delivered" : "Package in transit to destination"}</p>
                    <div className="mt-2 flex flex-wrap gap-x-8 gap-y-1 text-neutral-500">
                      <span>
                        Last updated: {s.updatedAt}
                        {s.carrier && ` · ${s.carrier}`}
                      </span>
                      {order.status === "delivered" ? <span>Delivered: {s.deliveredAt}</span> : s.expected && <span>Estimated delivery: {s.expected}</span>}
                    </div>
                  </div>

                  {order.status === "shipping" && may.status && (
                    <div className="mt-5 flex justify-end">
                      <button type="button" onClick={markDelivered} disabled={pending} className="h-10 rounded-md border border-neutral-300 px-4 text-[13px] text-neutral-700 transition hover:border-green-600 hover:text-green-700 disabled:opacity-60">
                        {pending ? "Saving…" : "Mark as Delivered"}
                      </button>
                    </div>
                  )}
                </div>
              </Card>
            )}
          </div>

          <div className="space-y-5">
            {/* Customer Information */}
            <Card title="Customer Information">
              <dl className="grid grid-cols-2 gap-x-6 gap-y-6 px-5 pt-7 pb-7 text-xs sm:px-6">
                {[
                  ["Name", order.customer.name],
                  ["Phone", order.customer.phone],
                  ["Email", order.customer.email],
                  ["Delivery Method", order.customer.method],
                ].map(([k, v]) => (
                  <div key={k} className="min-w-0">
                    <dt className="font-medium text-ink">{k}</dt>
                    <dd className="mt-2 break-words text-neutral-500">{v}</dd>
                  </div>
                ))}
                <div className="col-span-2">
                  <dt className="font-medium text-ink">{order.customer.method === "Pick up" ? "Pickup" : "Shipping Address"}</dt>
                  <dd className="mt-2 space-y-0.5 text-neutral-500">
                    {order.customer.address.length ? order.customer.address.map((line) => <p key={line}>{line}</p>) : <p>—</p>}
                  </dd>
                </div>
                {order.note && (
                  <div className="col-span-2 rounded-md bg-amber-50 px-3 py-2 text-amber-900">
                    <dt className="font-medium">Internal note</dt>
                    <dd className="mt-1">{order.note}</dd>
                  </div>
                )}
              </dl>
            </Card>

            {/* Order Summary */}
            <Card title="Order Summary">
              <dl className="space-y-5 px-5 pt-7 pb-7 text-xs sm:px-6">
                {[
                  ["Subtotal", naira(order.summary.subtotal)],
                  [order.summary.discountLabel, `-${naira(order.summary.discount)}`],
                  ["Shipping", naira(order.summary.shipping)],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4">
                    <dt className="text-ink">{k}</dt>
                    <dd className="text-ink">{v}</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-4 border-t-2 border-neutral-200 pt-6 font-medium">
                  <dt className="text-ink">Total</dt>
                  <dd className="text-ink">{naira(order.summary.total)}</dd>
                </div>
              </dl>
            </Card>
          </div>
        </div>
      </div>

      {shipping && (
        <ShipmentModal
          orders={[order.id]}
          onClose={() => setShipping(false)}
          onDone={(res) => {
            setShipping(false);
            setToast({ text: res.message });
            router.refresh();
          }}
        />
      )}
      {toast && (
        <p role="status" className={`fixed right-4 bottom-4 z-50 max-w-xs rounded-lg px-4 py-3 text-sm text-white shadow-xl ${toast.error ? "bg-red-600" : "bg-ink"}`}>
          {toast.text}
        </p>
      )}
    </>
  );
}
