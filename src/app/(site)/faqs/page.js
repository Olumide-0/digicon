import Link from "next/link";
import PageIntro from "@/components/ui/PageIntro";
import LinkedText from "@/components/ui/LinkedText";
import { faqGroups } from "@/data/help";

export const metadata = { title: "FAQs", description: "Answers to common questions about ordering, payment, delivery, returns and your Digicon account." };

function Chevron() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0 text-neutral-500 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

// Frequently asked questions, grouped, as open/close rows (native <details>, works without JavaScript).
export default function FaqsPage() {
  return (
    <div className="bg-white px-4 pt-6 pb-20 text-ink sm:px-8 sm:pt-10 lg:px-12 xl:px-16">
      <PageIntro crumbs={[{ label: "Home", href: "/" }, { label: "FAQs", href: "/faqs" }]} title="Frequently Asked Questions">
        Quick answers about ordering, payment, delivery, returns and your account. Can&apos;t find what you need? Our team is happy to help.
      </PageIntro>

      <nav aria-label="FAQ topics" className="mt-6 flex flex-wrap gap-2 text-xs">
        {faqGroups.map((g, i) => (
          <a key={g.title} href={`#faq-${i}`} className="rounded-full border border-neutral-300 px-3.5 py-1.5 transition hover:border-brand hover:text-brand">
            {g.title}
          </a>
        ))}
      </nav>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start">
        <div className="space-y-6">
          {faqGroups.map((group, i) => (
            <section key={group.title} id={`faq-${i}`} aria-labelledby={`faq-${i}-title`} className="scroll-mt-24 rounded-xl bg-[#f4f4f6] px-5 py-6 sm:px-8">
              <h2 id={`faq-${i}-title`} className="text-base font-semibold">
                {group.title}
              </h2>
              <div className="mt-3 divide-y divide-neutral-300">
                {group.items.map((item) => (
                  <details key={item.q} className="group py-4">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium marker:hidden hover:text-brand [&::-webkit-details-marker]:hidden">
                      {item.q}
                      <Chevron />
                    </summary>
                    <p className="mt-3 max-w-3xl text-sm leading-relaxed text-neutral-600">
                      <LinkedText text={item.a} />
                    </p>
                  </details>
                ))}
              </div>
            </section>
          ))}
        </div>

        <aside className="rounded-xl bg-[#f4f4f6] px-5 py-6 text-sm lg:sticky lg:top-24">
          <h2 className="font-semibold">Still need help?</h2>
          <p className="mt-2 leading-relaxed text-neutral-600">Send us a message and we&apos;ll get back to you as soon as we can.</p>
          <Link href="/contact#get-in-touch" className="mt-5 block rounded-md bg-brand py-2.5 text-center font-semibold text-white transition hover:bg-brand-hover">
            Contact us
          </Link>
          <Link href="/delivery-returns" className="mt-3 block text-center text-brand hover:underline">
            Delivery &amp; Returns
          </Link>
        </aside>
      </div>
    </div>
  );
}
