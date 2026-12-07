import assert from 'node:assert/strict';
import test from 'node:test';
import { blendTemperature, react, reactDuringTemperatureChange } from '../src/chemistry-practice.js';
import { summarizeRecipe } from '../src/chemistry-recipes.js';

const batch = (action, fields = {}) => ({ action, vessel: 'batch', ...fields });
const add = (name, amount, vessel = 'batch') => ({ action: 'mix', vessel, reagents: [{ name, amount }] });

test('the game mixes temperatures by liquid volume with deci-degree truncation', () => {
  assert.equal(blendTemperature(200, 120, 200), 70);
  assert.equal(blendTemperature(100, 120, 200), 53.3);
  assert.equal(blendTemperature(0, 120, 200), 20);
  assert.equal(blendTemperature(100, 120, 0), 120);
});

test('recipe state retains heat through ejection and transfers but room-temperature additions cool it', () => {
  const steps = [
    add('Water', 2), batch('thermal', { temperature: 120 }),
    batch('note', { note: 'Eject the beaker' }), add('Water', 2, 'reserve'),
    batch('transfer'), batch('thermal', { vessel: 'reserve', temperature: 20 }),
  ];
  const result = summarizeRecipe(steps);
  assert.equal(result[2].temperatures.batch, 120);
  assert.deepEqual(result[4].temperatures, { batch: 20, reserve: 70 });
  assert.equal(result[5].temperatures.reserve, 20);
});

test('recipe additions are blended before checking temperature-dependent reactions', () => {
  const result = summarizeRecipe([
    add('Ammonia', 1), batch('thermal', { temperature: 120 }), add('Ethanol', 1),
    batch('thermal', { temperature: 100 }),
  ]);
  assert.equal(result[2].temperatures.batch, 70);
  assert.deepEqual(result[2].batch, { Ammonia: 100, Ethanol: 100 });
  assert.deepEqual(result[3].batch, { Diethylamine: 200 });
});

test('emptying the vessel leaves the next addition at its incoming temperature', () => {
  const result = summarizeRecipe([
    add('Water', 2), batch('thermal', { temperature: 120 }),
    batch('bottles', { count: 1, amount: 2 }), add('Water', 2),
  ]);
  assert.deepEqual(result[2].batch, {});
  assert.equal(result[3].temperatures.batch, 20);
});

test('heating checks crossed bands as well as the final target', () => {
  const mixture = { Ammonia: 100, Ethanol: 100 };
  assert.deepEqual(reactDuringTemperatureChange(mixture, 20, 200), { Diethylamine: 200 });
});

test('an eligible catalyst allows the entire batch before the catalyst is checked again', () => {
  const mixture = { Oxygen: 600, Phoron: 500 };
  assert.deepEqual(react(mixture), { Dexalin: 300 });
  assert.deepEqual(mixture, { Phoron: 470, Dexalin: 300 });
  mixture.Oxygen = 200;
  assert.deepEqual(react(mixture), {});
});
