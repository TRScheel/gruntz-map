import assert from 'node:assert/strict';
import test from 'node:test';
import { startTrainingAction, ticksPerSecond } from '../src/medical-simulation.js';
import { advanceTriageTrial, assignTrialCpr, createTriageTrial, currentTrialPatients, sendTrialPatient, trialDifficulties,
  trialDuration, trialScore } from '../src/triage-trials.js';

const rules = {
  tuning: { ReviveGraceSeconds: 300, CprDoAfterTicks: 80, CprExtendSeconds: 7, CprCooldownSeconds: 7, CprOxyHealCenti: 1000,
    NaturalHealCenti: 10, TreatedHealCenti: 37, AutohealCutoffCenti: 1500, OxygenRecoveryCenti: 67 },
  defib: { ticks: 140, heal: 1200 },
  reagents: {},
};

test('trial seeds reproduce wounds and arrivals across all four difficulties', () => {
  for (const [difficulty, count] of Object.entries(trialDifficulties)) {
    const trial = createTriageTrial(difficulty, 'share-me', rules);
    const clone = createTriageTrial(difficulty, 'share-me', rules);
    assert.equal(JSON.stringify(trial), JSON.stringify(clone));
    assert.notEqual(JSON.stringify(trial.roster), JSON.stringify(createTriageTrial(difficulty, 'another', rules).roster));
    assert.equal(currentTrialPatients(trial).length, count);
    assert.deepEqual(trial.roster.slice(count).map(({ arrival }) => arrival / ticksPerSecond), [120, 240, 360, 480]);
    advanceTriageTrial(trial, rules, 120 * ticksPerSecond - 1);
    assert.equal(currentTrialPatients(trial).length, count);
    advanceTriageTrial(trial, rules, 1);
    assert.equal(currentTrialPatients(trial).length, count + 1);
    advanceTriageTrial(trial, rules, trialDuration);
    assert.equal(trial.tick, trialDuration);
    assert.equal(currentTrialPatients(trial).length, count + 4);
  }
});

test('Hard can save all opening patients by shock deadline and punishes a four-second late start', () => {
  const trial = createTriageTrial('hard', 'benchmark', rules);
  const first = currentTrialPatients(trial).sort((a, b) => a.patient.reviveUntil - b.patient.reviveUntil);
  const defib = { charges: 15, ready: true };
  for (const entry of first) {
    assert(startTrainingAction(entry.patient, rules, 'defib', 'chest', defib).started);
    advanceTriageTrial(trial, rules, rules.defib.ticks);
    assert(!entry.patient.dead);
  }
  assert.equal(trialScore(trial).saved, 3);
  const late = createTriageTrial('hard', 'benchmark', rules);
  advanceTriageTrial(late, rules, 4 * ticksPerSecond);
  const earliest = currentTrialPatients(late).reduce((a, b) => a.patient.reviveUntil < b.patient.reviveUntil ? a : b);
  assert(earliest.patient.reviveUntil - late.tick < rules.tuning.CprDoAfterTicks);
});

test('Impossible has two equally urgent patients and two interventions cannot finish in time', () => {
  for (const seed of ['benchmark', 'second seed', 'third seed']) {
    const trial = createTriageTrial('impossible', seed, rules);
    const urgent = currentTrialPatients(trial).sort((a, b) => a.patient.reviveUntil - b.patient.reviveUntil);
    const deadline = urgent[0].patient.reviveUntil;
    assert.equal(urgent[1].patient.reviveUntil, deadline);
    assert(rules.defib.ticks < deadline);
    assert(deadline <= 2 * Math.min(rules.defib.ticks, rules.tuning.CprDoAfterTicks));
    const kit = { charges: 15, ready: true };
    assert(startTrainingAction(urgent[0].patient, rules, 'defib', 'chest', kit).started);
    advanceTriageTrial(trial, rules, deadline);
    assert.equal(trialScore(trial).lost, 1);
  }
});

test('a conscious helper performs CPR while another patient is treated and stops after revival', () => {
  const trial = createTriageTrial('medium', 'helper test', rules);
  const [helper] = currentTrialPatients(trial).filter(({ patient }) => !patient.dead);
  const [target] = currentTrialPatients(trial).filter(({ patient }) => patient.dead);
  const initial = target.patient.reviveUntil;
  assert.match(assignTrialCpr(trial, target, helper).message, /will perform CPR/);
  advanceTriageTrial(trial, rules, rules.tuning.CprDoAfterTicks + 1);
  assert.equal(target.patient.reviveUntil, initial + 7 * ticksPerSecond);
  assert(startTrainingAction(target.patient, rules, 'defib', 'chest', { charges: 15, ready: true }).started);
  advanceTriageTrial(trial, rules, rules.defib.ticks + 20 * ticksPerSecond);
  assert.equal(helper.assignment, null);
  assert.equal(trialScore(trial).saved, 1);
  assert.match(sendTrialPatient(trial, helper).message, /returned to the frontline/);
  assert.match(sendTrialPatient(trial, target).message, /returned to the frontline/);
  advanceTriageTrial(trial, rules, 60 * ticksPerSecond);
  assert.equal(trialScore(trial).gunTicks / (60 * ticksPerSecond), 2);
});
