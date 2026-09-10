'use strict';

/**
 * What CelebrateBanner is selling right now.
 *
 * DIGITAL-ONLY MODE. Printed/physical fulfilment is suspended pending tax and operational
 * review, so no customer may buy a physical product today — from any surface, by any route.
 *
 * This is the AUTHORITATIVE gate. The storefront has its own mirror for display
 * (web/lib/pricing.ts), but display is not enforcement: the checkout route re-checks every
 * requested product id against this file, so a hand-crafted request, a stale URL, a forged
 * payload or a saved cart cannot create a printed order.
 *
 * Deliberately NOT destructive. The print SKU, its price, the shipping-address collection
 * and the whole print fulfilment path stay implemented and tested — they are gated, not
 * deleted, so reactivating print is a one-line change here plus its mirror.
 *
 * Dependency-free: the pre-deploy suite runs `node --test` with no npm install.
 */

/**
 * Master switch. `false` = digital downloads only.
 *
 * Overridable by SALES_MODE=all for a controlled re-enable, so print can be switched back on
 * without a deploy. Any other value (including unset) keeps the safe digital-only default —
 * this fails CLOSED, which is the only acceptable direction for a gate that decides whether
 * we take money for something we are not currently fulfilling.
 */
const PHYSICAL_FULFILLMENT_ENABLED = process.env.SALES_MODE === 'all';

/** Product ids that may be purchased today, whatever the client asks for. */
const SELLABLE_PRODUCT_IDS = PHYSICAL_FULFILLMENT_ENABLED
  ? ['digital', 'print', 'video']
  : ['digital'];

/** True when this product id may be charged for right now. */
function isSellableProductId(productId) {
  return SELLABLE_PRODUCT_IDS.includes(productId);
}

/**
 * Customer-facing rejection for a product that exists but is not for sale. Says what is
 * true without exposing internal state, and never implies the product is broken.
 */
function unavailableMessage(productId) {
  if (productId === 'print') {
    return 'Printed products are not available for purchase right now. Digital downloads only.';
  }
  return `${productId} is not available for purchase right now.`;
}

module.exports = {
  PHYSICAL_FULFILLMENT_ENABLED,
  SELLABLE_PRODUCT_IDS,
  isSellableProductId,
  unavailableMessage,
};
