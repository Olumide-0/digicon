"use client";

import { useEffect, useState, useTransition } from "react";
import SelectField from "@/components/ui/SelectField";
import { CARRIERS } from "@/lib/checkout/orderStatus";
import { startShipmentAction } from "@/lib/checkout/adminActions";

const field = "h-12 w-full rounded-md border border-neutral-200 bg-white px-4 text-sm text-ink placeholder:text-xs placeholder:text-neutral-400 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20";
const today = () => new Date().toISOString().slice(0, 10);

// "Start New Shipment" (design): Order ID, Carrier, Tracking Number, Delivery Date → Save shipment.
// orders: the order ids being shipped; if empty, the admin picks one from `choices`
// ([{ value: id, label, meta }]). onDone(result) is called with the server's reply.
export default function ShipmentModal({ orders, choices = [], onClose, onDone }) {
  const [chosen, setChosen] = useState("");
  const targets = orders.length ? orders : chosen ? [chosen] : [];
  const [carrier, setCarrier] = useState("");
  const [tracking, setTracking] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [error, setError] = useState(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const save = () => {
    if (!targets.length) return setError(choices.length ? "Choose the order to ship." : "There are no pending or processing orders to ship.");
    start(async () => {
      const res = await startShipmentAction(targets, { carrier, tracking, deliveryDate });
      if (res.error) return setError(res.error);
      onDone(res);
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-800/55 backdrop-blur-[2px] sm:p-6">
      <div role="dialog" aria-modal="true" aria-labelledby="ship-title" className="flex h-full w-full flex-col overflow-y-auto bg-white px-5 pt-8 pb-6 text-left text-ink sm:h-auto sm:max-h-full sm:min-h-[34rem] sm:max-w-[44rem] sm:rounded-sm sm:px-8 sm:pt-9 sm:pb-8">
        <div className="flex items-start justify-between gap-6">
          <h2 id="ship-title" className="text-lg font-semibold text-black">
            Start New Shipment
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="-mt-1 p-1 text-black transition hover:text-brand">
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
              <path d="M5 5l14 14M19 5 5 19" />
            </svg>
          </button>
        </div>

        <div className="mt-8 flex-1 space-y-7">
          {orders.length ? (
            <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
              <span className="text-sm font-medium text-black">Order ID{orders.length > 1 ? "s" : ""}</span>
              <span className="text-base font-semibold text-black">{orders.map((id) => `#${id}`).join(", ")}</span>
            </div>
          ) : (
            <div>
              <p className="mb-3 text-sm font-medium text-black">Order ID</p>
              <SelectField
                name="ship-order"
                label="Order ID"
                value={chosen}
                onChange={(e) => {
                  setChosen(e.target.value);
                  setError(null);
                }}
                options={choices}
                placeholder={choices.length ? "Choose a pending or processing order" : "No orders waiting to be shipped"}
              />
              <p className="mt-2 text-xs text-neutral-500">Tip: tick several orders in the table first to ship them together.</p>
            </div>
          )}
          <div className="grid gap-7 sm:grid-cols-2 sm:gap-5">
            <div>
              <p className="mb-3 text-sm font-medium text-black">Carrier</p>
              <SelectField name="ship-carrier" label="Carrier" value={carrier} onChange={(e) => setCarrier(e.target.value)} options={CARRIERS.map((c) => ({ value: c, label: c }))} placeholder="Choose the carrier" />
            </div>
            <div>
              <label htmlFor="ship-tracking" className="mb-3 block text-sm font-medium text-black">
                Tracking Number
              </label>
              <input id="ship-tracking" value={tracking} onChange={(e) => setTracking(e.target.value)} maxLength={60} placeholder="e.g. 1Z999AA1234567890" className={field} />
            </div>
          </div>
          <div>
            <label htmlFor="ship-date" className="mb-3 block text-sm font-medium text-black">
              Delivery Date
            </label>
            <input
              id="ship-date"
              type="date"
              min={today()}
              value={deliveryDate}
              onChange={(e) => {
                setDeliveryDate(e.target.value);
                setError(null);
              }}
              className={`${field} text-neutral-700`}
            />
            <p className="mt-2 text-xs text-neutral-500">When the customer should expect it. Shown to them as the estimated delivery.</p>
          </div>
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
        </div>

        <div className="mt-10 flex justify-end">
          <button type="button" onClick={save} disabled={pending} className="h-10 rounded-md bg-brand px-4 text-[13px] font-medium text-white transition hover:bg-brand-hover disabled:opacity-60">
            {pending ? "Saving…" : "Save shipment"}
          </button>
        </div>
      </div>
    </div>
  );
}
