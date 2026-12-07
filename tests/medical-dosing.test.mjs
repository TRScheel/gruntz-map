import assert from 'node:assert/strict';
import test from 'node:test';
import { medicineHealing, planDose } from '../src/medical-dosing.js';

const meralyne = { metabolism: 20, overdose: 1500, critical: 2500, properties: { Neogenetic: 300 } };

test('dose calculations include pending pills and the final fractional cycle', () => {
  const effect = medicineHealing(meralyne.properties).brute;
  const plan = planDose(meralyne, 140, 20, 240, 3000, effect);
  assert.equal(plan.neededCycles, 20);
  assert.equal(plan.minimumAdditional, 221);
  assert.equal(plan.additional, 240);
  assert.equal(plan.healing, 3000);
  assert.equal(plan.seconds, 40);
});

test('a repeat stock shot crosses critical OD when the earlier shot is still active', () => {
  const effect = medicineHealing(meralyne.properties).brute;
  assert.equal(planDose(meralyne, 0, 0, 1500, 3000, effect).overdose, '');
  assert.equal(planDose(meralyne, 1500, 0, 1000, 3000, effect).overdose, 'Overdose');
  assert.equal(planDose(meralyne, 1500, 0, 1500, 3000, effect).overdose, 'Critical overdose');
});

test('Dexalin Plus needs one cycle to clear existing oxygen damage', () => {
  const dexalin = { metabolism: 20, overdose: 1500, critical: 2500, properties: { Oxygenating: 600 } };
  const effect = medicineHealing(dexalin.properties).oxygen;
  const plan = planDose(dexalin, 0, 0, 100, 2000, effect);
  assert.equal(plan.neededCycles, 1);
  assert.equal(plan.additional, 20);
  assert.equal(plan.minimumAdditional, 1);
  assert.equal(plan.cycles, 5);
});
