import Link from "next/link";
import { redirect } from "next/navigation";
import { unsubscribe, validUnsubscribe } from "@/lib/newsletter";

export const metadata = { title: "Unsubscribe", robots: { index: false } };

// From the "Unsubscribe" link in newsletter emails. Asks before unsubscribing, because email
// security scanners open links on their own and must not unsubscribe people by accident.
export default async function UnsubscribePage({ searchParams }) {
  const { email = "", sig = "", done } = await searchParams;
  const valid = validUnsubscribe(email, sig);

  async function confirm() {
    "use server";
    if (validUnsubscribe(email, sig)) await unsubscribe(email);
    redirect(`/newsletter/unsubscribe?email=${encodeURIComponent(email)}&sig=${encodeURIComponent(sig)}&done=1`);
  }

  return (
    <div className="flex min-h-[60vh] items-center justify-center bg-[#f4f4f6] px-4 py-16 text-ink">
      <section className="w-full max-w-md rounded-2xl bg-white px-6 py-10 text-center shadow-sm">
        {!valid ? (
          <>
            <h1 className="text-xl font-semibold">This link isn&apos;t valid</h1>
            <p className="mt-3 text-sm text-neutral-600">Please use the Unsubscribe link from one of our emails.</p>
          </>
        ) : done ? (
          <>
            <h1 className="text-xl font-semibold">You&apos;re unsubscribed</h1>
            <p className="mt-3 text-sm text-neutral-600">
              <b className="text-ink">{email}</b> won&apos;t get Digicon newsletters any more. You can subscribe again any time from the bottom of
              our website.
            </p>
          </>
        ) : (
          <>
            <h1 className="text-xl font-semibold">Unsubscribe from Digicon emails?</h1>
            <p className="mt-3 text-sm text-neutral-600">
              <b className="text-ink">{email}</b> will stop getting our deals and new-release emails. Order emails and receipts aren&apos;t affected.
            </p>
            <form action={confirm} className="mt-6">
              <button type="submit" className="h-11 rounded-xl bg-brand px-6 text-sm font-bold text-white transition hover:bg-brand-hover">
                Yes, unsubscribe me
              </button>
            </form>
          </>
        )}
        <Link href="/" className="mt-6 inline-block text-sm text-brand hover:underline">
          Back to the shop
        </Link>
      </section>
    </div>
  );
}
