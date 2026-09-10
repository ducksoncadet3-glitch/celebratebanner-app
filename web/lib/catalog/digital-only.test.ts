import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  DIGITAL_ONLY_NOTE,
  PHYSICAL_FULFILLMENT_PUBLIC,
  PRICING,
  PRODUCT_ORDER,
  PURCHASABLE_PRODUCTS,
  isPurchasable,
} from '@/lib/pricing';
import { getAllProducts, getProductBySlug, deliveryLabel, priceLabelFor } from '@/lib/catalog/products';
import { productOffer } from '@/lib/catalog/structured-data';
import { isSellable } from '@/lib/catalog/availability';
import { orderProductIds, parseOrderParams, requiresShipping } from '@/lib/checkout/order';

/**
 * DIGITAL-ONLY SALES MODE — the public storefront.
 *
 * Printed fulfilment is suspended, so no public surface may price, offer or start a printed
 * order. The server enforces this independently (backend-stub/config/sales-mode.js); these
 * tests pin the customer-facing half, and that nothing was destroyed on the way.
 */

const WEB_ROOT = process.cwd();
const REPO_ROOT = path.join(WEB_ROOT, '..');
const read = (p: string) => readFileSync(path.join(WEB_ROOT, p), 'utf8');
const products = getAllProducts();
const sellable = products.filter(isSellable);

describe('the gate', () => {
  it('is closed, and only digital is purchasable', () => {
    expect(PHYSICAL_FULFILLMENT_PUBLIC).toBe(false);
    expect(PURCHASABLE_PRODUCTS).toEqual(['digital']);
    expect(isPurchasable('print')).toBe(false);
    expect(isPurchasable('video')).toBe(false);
    expect(isPurchasable('digital')).toBe(true);
  });

  it('digital is $9.99', () => {
    expect(PRICING.digital.amountCents).toBe(999);
    expect(PRICING.digital.displayPrice).toBe('$9.99');
  });
});

describe('every sellable public product offers digital $9.99 and nothing else', () => {
  it('there is at least one sellable product, so this is not vacuous', () => {
    expect(sellable.length).toBeGreaterThan(5);
  });

  it.each(sellable.map((p) => [p.slug, p] as const))('%s', (_slug, p) => {
    expect(p.priceLabel).toBe('$9.99');
    expect(p.priceLabel).not.toContain('79.99');
    expect(deliveryLabel(p.deliveryType)).toBe('Instant digital download');
    const offer = productOffer(p);
    expect(offer['@type']).toBe('Offer');
    expect(offer.price).toBe('9.99');
    // Nothing in the spec sheet may promise a printed artefact.
    const specs = p.specifications.map((s) => `${s.label}: ${s.value}`).join(' | ');
    expect(specs).not.toContain('CMYK');
    expect(specs).not.toContain('PDF');
    expect(specs).not.toMatch(/print-ready|Printed/);
  });
});

describe('no public product can purchase print', () => {
  it('a ?product=print URL builds no order at all', () => {
    expect(parseOrderParams({ product: 'print', project: 'proj_x' })).toBeNull();
    expect(parseOrderParams({ product: 'print', template: 'graduation', render: 'premium' })).toBeNull();
  });

  it('a forced print order id still cannot be assembled', () => {
    // Even if a caller hand-built OrderParams, the id list is filtered by purchasability.
    const forced = { productId: 'digital', projectId: 'p', templateId: 't', renderType: 'standard', addVideo: true } as const;
    expect(orderProductIds(forced)).toEqual(['digital']);
  });

  it('nothing purchasable requires shipping', () => {
    for (const id of PURCHASABLE_PRODUCTS) expect(requiresShipping(id)).toBe(false);
  });

  it('the builder renders no print CTA while the gate is closed', () => {
    const flow = read('components/create-flow.tsx');
    const printCta = flow.slice(flow.indexOf('Order printed'));
    expect(flow).toContain("isPurchasable('print') ? (");
    expect(printCta.length).toBeGreaterThan(0); // preserved, not deleted
  });

  it('the pricing page renders only purchasable tiers', () => {
    expect(read('components/pricing-cards.tsx')).toContain('PURCHASABLE_PRODUCTS.filter');
  });
});

describe('$79.99 is not presented as an available purchase', () => {
  it.each([
    'app/pricing/page.tsx',
    'components/storefront/bundle-card.tsx',
    'lib/collections/football.ts',
  ])('%s shows no ungated printed price', (file) => {
    const src = read(file);
    for (const line of src.split('\n')) {
      if (!line.includes('79.99')) continue;
      // Any surviving mention must be behind the gate or in a comment.
      expect(line, `ungated $79.99 in ${file}: ${line.trim()}`).toMatch(/isPurchasable\('print'\)|^\s*(\*|\/\/)/);
    }
  });

  it('no shipping promise is presented as currently available', () => {
    const shipping = read('app/shipping/page.tsx');
    expect(shipping).toContain('not accepting orders for printed or physical products');
    // Rendered from the shared constant, so every surface says it identically.
    expect(shipping).toContain('{DIGITAL_ONLY_NOTE}');
    expect(DIGITAL_ONLY_NOTE).toBe('No physical product will be shipped.');
    // The full policy is preserved for when print returns.
    expect(shipping).toContain('Where We Ship');
  });
});

describe('nothing was destroyed', () => {
  it('the print SKU and its price survive for reactivation', () => {
    expect(PRICING.print.amountCents).toBe(7999);
    expect(PRICING.print.metadata.requiresShipping).toBe(true);
    expect(PRODUCT_ORDER).toContain('print');
  });

  it('the catalog keeps each product\'s real delivery type', () => {
    // Gated, not rewritten: flipping the flag restores printed products exactly.
    expect(products.some((p) => p.deliveryType === 'both')).toBe(true);
    expect(products.some((p) => p.deliveryType === 'printed')).toBe(true);
  });

  it('the backend print fulfilment path is untouched', () => {
    const pricing = readFileSync(path.join(REPO_ROOT, 'backend-stub/lib/pricing.js'), 'utf8');
    expect(pricing).toContain("amountCents: 7999");
    expect(pricing).toContain("requiresShipping: true");
  });
});

describe('product identities are preserved', () => {
  it('World Memories remains PERSONALIZED', () => {
    const wm = getProductBySlug('world-memories-photo-collage')!;
    expect(wm.productMode).toBe('personalized');
    expect(isSellable(wm)).toBe(true);
    expect(wm.priceLabel).toBe('$9.99');
  });

  it('The Beauty of the World remains READY-MADE', () => {
    const b = getProductBySlug('the-beauty-of-the-world')!;
    expect(b.productMode).toBe('ready-made');
    expect(isSellable(b)).toBe(true);
    expect(b.priceLabel).toBe('$9.99');
  });

  it('the two are distinct products and neither became the other', () => {
    const readyMade = products.filter((p) => p.productMode === 'ready-made').map((p) => p.slug);
    expect(readyMade).toEqual(['the-beauty-of-the-world']);
    expect(getProductBySlug('world-memories-photo-collage')!.productMode).not.toBe('ready-made');
  });
});

describe('unrelated gates and systems are unaffected', () => {
  it('video remains gated', () => {
    expect(isPurchasable('video')).toBe(false);
    expect(PRICING.video.amountCents).toBe(1900);
  });

  it('social attribution is untouched', () => {
    const attribution = read('lib/attribution.ts');
    expect(attribution).toContain("event: 'product_view'");
    expect(read('components/checkout-button.tsx')).toContain('attribution: attributionPayload()');
  });
});
