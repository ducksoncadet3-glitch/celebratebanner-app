'use strict';

/**
 * DIGITAL-ONLY SALES MODE — server-side enforcement.
 *
 * Printed fulfilment is suspended. Hiding print in the storefront is a UX decision; THIS is
 * the boundary that decides whether a card can be charged for a physical product. A
 * hand-crafted request, a stale checkout URL, a saved cart or a forged payload must all fail
 * here, whatever the browser was shown.
 *
 * The gate is a pure module, so every branch is exercised for real rather than inferred.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  PHYSICAL_FULFILLMENT_ENABLED,
  SELLABLE_PRODUCT_IDS,
  isSellableProductId,
  unavailableMessage,
} = require('../config/sales-mode');
const { PRICING, ALLOWED_PRODUCT_IDS, priceFor } = require('../lib/pricing');
const { purchasableProductIds, READY_MADE } = require('../config/ready-made-products');

const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const stripJs = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const CHECKOUT = read('routes/payments.checkout.js');
const WEBHOOK = read('routes/payments.webhook.js');

// ── the gate itself ──────────────────────────────────────────────────────────

test('only digital is sellable right now', () => {
  assert.equal(PHYSICAL_FULFILLMENT_ENABLED, false);
  assert.deepEqual(SELLABLE_PRODUCT_IDS, ['digital']);
  assert.equal(isSellableProductId('digital'), true);
  assert.equal(isSellableProductId('print'), false);
  assert.equal(isSellableProductId('video'), false);
});

test('the gate fails CLOSED for anything it does not recognise', () => {
  for (const junk of ['PRINT', 'print ', 'Print', '', null, undefined, 0, {}, ['print']]) {
    assert.equal(isSellableProductId(junk), false, `${JSON.stringify(junk)} must not be sellable`);
  }
});

test('re-enabling print is an explicit, exact opt-in', () => {
  // Anything other than SALES_MODE=all keeps digital-only — an unset, empty, misspelled or
  // truthy-looking value must never re-open physical fulfilment by accident.
  const src = stripJs(read('config/sales-mode.js'));
  assert.match(src, /process\.env\.SALES_MODE === 'all'/);
  assert.doesNotMatch(src, /SALES_MODE\s*\?\?|Boolean\(process\.env\.SALES_MODE\)|!==\s*'off'/);
});

test('the rejection tells the customer the truth without leaking internals', () => {
  const msg = unavailableMessage('print');
  assert.match(msg, /not available for purchase right now/i);
  assert.match(msg, /Digital downloads only/i);
  for (const leak of ['stripe', 'sql', 'token', 's3', 'env', 'undefined']) {
    assert.doesNotMatch(msg, new RegExp(leak, 'i'));
  }
});

// ── the checkout route is where it is enforced ───────────────────────────────

test('checkout rejects a product that is valid but not for sale', () => {
  const validate = CHECKOUT.slice(CHECKOUT.indexOf('function validate(body)'));
  assert.match(validate, /isSellableProductId\(i\.productId\)/,
    'every requested item must pass the sales-mode gate');
  assert.match(validate, /errs\.push\(unavailableMessage\(i\.productId\)\)/);
  // And the gate is checked on the items loop, i.e. before any Stripe call.
  assert.ok(
    CHECKOUT.indexOf('const errors = validate(body)') < CHECKOUT.indexOf('stripe.checkout.sessions.create'),
    'validation must run before a Checkout Session is created',
  );
});

test('a forged print request cannot reach Stripe', () => {
  // The handler returns 400 the moment validate() produces an error, so no session, no
  // project row and no charge can follow.
  assert.match(CHECKOUT, /if \(errors\.length\) return res\.status\(400\)\.json\(\{ error: errors\.join\('; '\) \}\)/);
});

test('shipping collection is unreachable while physical fulfilment is off', () => {
  // requiresShipping stays DERIVED from the SKU rather than hard-coded false, so print
  // returning restores address collection by itself — but only digital can pass the gate,
  // and digital does not require shipping.
  assert.equal(priceFor('digital').requiresShipping, false);
  assert.match(CHECKOUT, /shipping_address_collection/, 'the capability must be preserved');
  for (const id of SELLABLE_PRODUCT_IDS) {
    assert.equal(priceFor(id).requiresShipping, false,
      `${id} is sellable, so it must not require shipping in digital-only mode`);
  }
});

// ── nothing was destroyed ────────────────────────────────────────────────────

test('the print SKU, its price and its fulfilment path are preserved intact', () => {
  assert.equal(PRICING.print.amountCents, 7999, 'the price must not be edited away');
  assert.equal(PRICING.print.fulfillment, 'print');
  assert.equal(PRICING.print.requiresShipping, true);
  assert.ok(ALLOWED_PRODUCT_IDS.includes('print'), 'the id must remain known to the server');
});

test('ready-made print needs BOTH gates open', () => {
  const beauty = READY_MADE['the-beauty-of-the-world'];
  assert.deepEqual(purchasableProductIds(beauty), ['digital']);
  // Even a product whose own print fulfilment is certified stays digital-only while the
  // store is not selling physical goods.
  assert.deepEqual(
    purchasableProductIds({ ...beauty, printFulfillmentCertified: true }),
    ['digital'],
    'the store-wide gate must override a per-product certification',
  );
});

// ── the certified digital pipeline is untouched ──────────────────────────────

test('digital is still sellable at exactly $9.99', () => {
  assert.equal(PRICING.digital.amountCents, 999);
  assert.equal(isSellableProductId('digital'), true);
});

test('the webhook, fulfilment and refund revocation are unchanged', () => {
  const code = stripJs(WEBHOOK);
  assert.match(code, /fulfillReadyMade/, 'ready-made fulfilment must remain');
  assert.match(code, /enqueueRender/, 'personalized render fulfilment must remain');
  assert.match(code, /revokeProjectTokens\(projectId\)/, 'refund revocation must remain');
  assert.match(code, /dedupeKey: 'purchase_completed:' \+ session\.id/, 'purchase tracking must remain');
  // The sales gate belongs on the way IN, not in fulfilment: an order already paid for must
  // still be delivered even if the gate later closes.
  assert.doesNotMatch(code, /isSellableProductId/);
});

test('social attribution still reaches Stripe from checkout', () => {
  assert.match(CHECKOUT, /normalizeAttribution\(body\.attribution/);
  assert.match(CHECKOUT, /utmSource: attribution\.utmSource/);
  assert.match(CHECKOUT, /eventType: 'checkout_started'/);
});
