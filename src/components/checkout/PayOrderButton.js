"use client";

import { useActionState } from "react";
import { payOrderAction } from "@/lib/checkout/actions";

// "Pay ₦X now" / "Try again" on an unpaid order: starts a new Paystack payment for it.
export default function PayOrderButton({ orderId, label }) {
  const [state, action, pending] = useActionState(payOrderAction, undefined);
  return (
    <form action={action} className="mt-3">
      <input type="hidden" name="orderId" value={orderId} />
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-10 items-center rounded-md bg-brand px-5 text-sm font-semibold text-white transition hover:bg-brand-hover disabled:opacity-60"
      >
        {pending ? "Opening secure payment…" : label}
      </button>
      {state?.error && (
        <p role="alert" className="mt-2 text-xs text-red-600">
          {state.error}
        </p>
      )}
    </form>
  );
}
