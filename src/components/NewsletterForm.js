"use client";

import { useActionState, useEffect, useRef } from "react";
import { subscribeAction } from "@/lib/newsletterActions";

// Footer newsletter sign-up: saved in the database, with a confirmation email (see newsletterActions.js).
export default function NewsletterForm() {
  const [state, action, pending] = useActionState(subscribeAction, undefined);
  const formRef = useRef(null);

  useEffect(() => {
    if (state?.done) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="w-full" noValidate>
      <label htmlFor="newsletter-email" className="text-sm font-semibold sm:text-base">
        Subscribe to get the latest on sales, new releases and more …
      </label>
      {/* Bots fill in every field; people never see this one. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:gap-2">
        <input
          id="newsletter-email"
          name="email"
          type="email"
          required
          maxLength={254}
          placeholder="Enter email address"
          autoComplete="email"
          aria-invalid={Boolean(state?.error)}
          aria-describedby="newsletter-status"
          className="h-11 min-w-0 rounded-xl sm:flex-1 bg-white/20 px-4 text-sm text-white placeholder:text-white/50 outline-none transition focus:bg-white/25 focus:ring-2 focus:ring-brand/50"
        />
        <button
          type="submit"
          disabled={pending}
          className="h-11 shrink-0 rounded-xl bg-white px-5 text-sm font-medium text-ink transition hover:bg-brand disabled:opacity-60"
        >
          {pending ? "Subscribing…" : "Subscribe"}
        </button>
      </div>
      <p id="newsletter-status" aria-live="polite" className="mt-3 min-h-5 text-sm">
        {state?.done && <span className="text-brand">{state.message}</span>}
        {state?.error && <span className="text-red-400">{state.error}</span>}
      </p>
    </form>
  );
}
