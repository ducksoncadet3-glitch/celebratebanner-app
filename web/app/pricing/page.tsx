import { PricingCards } from '@/components/pricing-cards';
import { Container } from '@/components/ui/container';
import { buildMetadata } from '@/lib/seo';
import { DIGITAL_ONLY_NOTE, isPurchasable } from '@/lib/pricing';

export const metadata = buildMetadata({
  title: 'Pricing — Digital Download $9.99',
  description:
    'Digital banner $9.99. High-resolution file, instant download. Pay once. No subscriptions.',
  path: '/pricing',
});

/**
 * Digital-only mode: every answer here describes what a customer can actually buy today.
 * The printed-product questions are kept, gated, so they return with print rather than
 * being rewritten from scratch (see lib/pricing.ts PHYSICAL_FULFILLMENT_PUBLIC).
 */
const DIGITAL_FAQ = [
  {
    q: 'Do I pay anything before I see my banner?',
    a: 'No. You can design, upload photos, and preview your banner for free. Payment happens only when you choose to download.',
  },
  {
    q: 'What do I get with the digital banner?',
    a: 'A high-resolution file at 300 DPI with 0.125" bleed and a 0.25" safe margin. Send it to any local print shop, or share it digitally.',
  },
  {
    q: 'Do you ship a physical product?',
    a: 'Not right now. CelebrateBanner is digital-download only at the moment — no physical product will be shipped.',
  },
  {
    q: 'Can I get a refund?',
    a: 'Digital downloads are non-refundable once delivered. If something is wrong with your file, contact us and we&rsquo;ll make it right.',
  },
];

const PRINT_FAQ = [
  {
    q: 'How long does the printed banner take?',
    a: 'We print and ship within 1–2 business days, and the carrier typically delivers in another 2–3 business days. Most US customers receive their banner within 5 business days of ordering.',
  },
  {
    q: 'Can I get a refund on a printed banner?',
    a: 'For printed banners, contact us within 7 days of delivery and we&rsquo;ll make it right.',
  },
];

const FAQ = isPurchasable('print') ? [...DIGITAL_FAQ, ...PRINT_FAQ] : DIGITAL_FAQ;

export default function PricingPage() {
  return (
    <>
      <section className="bg-obsidian py-16 text-ivory sm:py-20">
        <Container>
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold">
              Pricing
            </p>
            <h1 className="mt-4 text-balance text-4xl text-ivory sm:text-5xl">
              Pay once. Keep it forever.
            </h1>
            <p className="mt-4 text-pretty text-ivory/75">
              No subscriptions, no watermarks, no nonsense. Just pick the format that fits and
              we&apos;ll deliver it in minutes.
            </p>
            {!isPurchasable('print') ? (
              <p className="mt-3 text-sm text-ivory/60">
                Digital Download — $9.99. High-resolution digital file. {DIGITAL_ONLY_NOTE}
              </p>
            ) : null}
          </div>
        </Container>
      </section>

      <section className="py-16 sm:py-20">
        <Container>
          <PricingCards />
        </Container>
      </section>

      <section className="bg-white py-16 sm:py-20" aria-labelledby="faq-heading">
        <Container>
          <h2 id="faq-heading" className="mb-8 text-center text-3xl sm:text-4xl">
            Frequently asked
          </h2>
          <div className="mx-auto max-w-2xl divide-y divide-gold/20 rounded-2xl border border-gold/20 bg-ivory">
            {FAQ.map((item) => (
              <details key={item.q} className="group p-5 sm:p-6">
                <summary className="flex cursor-pointer items-start justify-between gap-4 font-medium">
                  <span>{item.q}</span>
                  <span className="text-gold transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-pretty text-sm text-obsidian/75">{item.a}</p>
              </details>
            ))}
          </div>
        </Container>
      </section>
    </>
  );
}
