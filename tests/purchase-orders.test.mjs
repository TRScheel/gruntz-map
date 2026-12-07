import assert from 'node:assert/strict';
import test from 'node:test';
import { addPurchaseLine, purchasePrice, quotePurchase, validatePurchasePlan } from '../src/purchase-orders.js';

const atmRules = { fee: 25, slots: 14 };
const qmRules = { crates: 8 };
const line = (id, quantity = 1) => ({ id, quantity });
const entries = new Map([
  ['crowbar', { price: 20 }],
  ['hose', { price: 10, pack: 5, stackMax: 20 }],
  ['tent', { price: 500, drop: true }],
  ['rifle', { price: 4000 }],
]);

function quote(vendor, lines) {
  return quotePurchase({ vendor, lines }, entries, atmRules, qmRules, 75);
}

test('discounted ATM prices round per unit and each delivery charges the full fee', () => {
  assert.equal(purchasePrice({ price: 15 }, 'atm', 75), 1150);
  assert.equal(purchasePrice({ price: 1 }, 'atm', 75), 100);
  assert.equal(purchasePrice({ price: 0 }, 'atm', 75), 0);
  assert.equal(quote('atm', [line('crowbar', 14)]).total, 23500);
  assert.equal(quote('atm', [line('crowbar')]).total, 4000);
  assert.equal(quote('atm', []).fee, 0);
});

test('ATM orders count stacked packs, constrain distinct lines, and isolate separate drops', () => {
  assert.equal(quote('atm', [line('crowbar', 12), line('hose', 8)]).capacityUsed, 14);
  assert.match(quote('atm', [line('crowbar', 12), line('hose', 9)]).issue, /14-slot/);
  const offers = new Map(Array.from({ length: 13 }, (_, index) => [String(index), { price: 1 }]));
  const lines = [...offers.keys()].map((id) => line(id));
  assert.equal(quotePurchase({ vendor: 'atm', lines: lines.slice(1) }, offers, atmRules, qmRules, 100).issue, '');
  assert.match(quotePurchase({ vendor: 'atm', lines }, offers, atmRules, qmRules, 100).issue, /12 different/);
  assert.equal(quote('atm', [line('tent')]).issue, '');
  assert.match(quote('atm', [line('tent', 2)]).issue, /on its own/);
  assert.match(quote('atm', [line('tent'), line('crowbar')]).issue, /on its own/);
  assert.equal(addPurchaseLine({ vendor: 'atm', lines: [line('hose', 99)] }, 'hose'), null);
});

test('QM applies list prices and caps orders at eight crates', () => {
  const order = quote('qm', [line('rifle', 8)]);
  assert.equal(order.total, 3200000);
  assert.equal(order.fee, 0);
  assert.equal(order.discount, 0);
  assert.match(quote('qm', [line('rifle', 9)]).issue, /8-crate/);
});

test('saved purchase plans retain vendor and line order and reject invalid quantities', () => {
  const plan = { kind: 'gruntzmapper-purchase-plan', version: 1, name: 'Round start', role: 'Loadout.Executive', map: 'LV759',
    orders: [{ vendor: 'qm', lines: [line('rifle')] }, { vendor: 'atm', lines: [line('tent')] }] };
  assert.deepEqual(validatePurchasePlan(plan), plan);
  assert.throws(() => validatePurchasePlan({ ...plan, orders: [{ vendor: 'atm', lines: [line('tent', 0)] }] }), /invalid item or quantity/);
});
