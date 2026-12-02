import Link from "next/link";
import PageIntro from "@/components/ui/PageIntro";
import LinkedText from "@/components/ui/LinkedText";
import { deliveryReturns } from "@/data/help";

export const metadata = { title: "Delivery & Returns", description: "Delivery fees, free store pickup, returns, refunds and cancellations at Digicon." };

export default function DeliveryReturnsPage() {
  return (
    <div className="bg-white px-4 pt-6 pb-20 text-ink sm:px-8 sm:pt-10 lg:px-12 xl:px-16">
      <PageIntro crumbs={[{ label: "Home", href: "/" }, { label: "Delivery & Returns", href: "/delivery-returns" }]} title="Delivery & Returns">
        Everything you need to know about getting your order and what to do if something isn&apos;t right.
      </PageIntro>

      <div className="mt-8 grid gap-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:items-start">
        <nav aria-label="On this page" className="rounded-xl bg-[#f4f4f6] px-5 py-5 text-sm lg:sticky lg:top-24">
          <p className="font-semibold text-neutral-600">On this page</p>
          <ul className="mt-3 space-y-2">
            {deliveryReturns.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="text-neutral-700 hover:text-brand">
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="space-y-6">
          {deliveryReturns.map((s) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className="scroll-mt-24 rounded-xl bg-[#f4f4f6] px-5 py-6 sm:px-8">
              <h2 id={`${s.id}-title`} className="text-base font-semibold">
                {s.title}
              </h2>
              <div className="mt-3 max-w-3xl space-y-3 text-sm leading-relaxed text-neutral-600">
                {s.paragraphs.map((p) => (
                  <p key={p}>
                    <LinkedText text={p} />
                  </p>
                ))}
                {s.list && (
                  <ul className="list-disc space-y-1 pl-5">
                    {s.list.map((li) => (
                      <li key={li}>{li}</li>
                    ))}
                  </ul>
                )}
                {s.after?.map((p) => (
                  <p key={p}>
                    <LinkedText text={p} />
                  </p>
                ))}
              </div>
            </section>
          ))}

          <p className="text-sm text-neutral-600">
            Have a question that isn&apos;t answered here? See our{" "}
            <Link href="/faqs" className="font-medium text-brand hover:underline">
              FAQs
            </Link>{" "}
            or{" "}
            <Link href="/contact#get-in-touch" className="font-medium text-brand hover:underline">
              contact us
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
