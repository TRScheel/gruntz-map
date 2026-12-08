import assert from 'node:assert/strict';
import test from 'node:test';
import { administerTrainingDose, startTrainingAction, ticksPerSecond } from '../src/medical-simulation.js';
import { advanceTriageTrial, assignTrialCpr, createTriageTrial, currentTrialPatients, sendTrialPatient, trialDifficulties,
  trialDuration, trialScore } from '../src/triage-trials.js';

const epi = 'Reagent.Medical.Adrenaline';
const operation = (toolClass, ticks, require, set) => ({
  toolClass, ticks, require, set, label: toolClass, zones: ['All'], block: [], requireAny: [], clear: [], priority: 1,
});
const heartOperations = {
  InciseSkin: operation('Incision', 60, [], ['SkinCut']),
  RetractSkin: operation('Retract', 60, ['SkinCut'], ['SkinOpen']),
  SawBone: operation('SeverBone', 120, ['SkinOpen'], ['BoneSawed']),
  PryOpenBone: operation('PryEncased', 60, ['BoneSawed'], ['BoneOpen']),
  OrganRepairChest: { ...operation('OrganRepair', 90, ['BoneOpen'], []), healsCavityOrgan: true, cavityOrgans: ['Heart'] },
};
const rules = {
  tuning: { ReviveGraceSeconds: 300, CprDoAfterTicks: 80, CprExtendSeconds: 7, CprCooldownSeconds: 7, CprOxyHealCenti: 1000,
    NaturalHealCenti: 10, TreatedHealCenti: 37, AutohealCutoffCenti: 1500, OxygenRecoveryCenti: 67, EpiBonusCenti: 2000 },
  defib: { ticks: 140, heal: 1200 },
  epiReagent: epi,
  reagents: { [epi]: { name: 'Epinephrine', metabolism: 20, overdose: 1050, critical: 2000, properties: { Painkilling: 200 } } },
  surgeryOperations: heartOperations,
};

test('trial seeds reproduce wounds and arrivals across all four difficulties', () => {
  for (const [difficulty, count] of Object.entries(trialDifficulties)) {
    const trial = createTriageTrial(difficulty, 'share-me', rules);
    const clone = createTriageTrial(difficulty, 'share-me', rules);
    assert.equal(JSON.stringify(trial), JSON.stringify(clone));
    assert.notEqual(JSON.stringify(trial.roster), JSON.stringify(createTriageTrial(difficulty, 'another', rules).roster));
    assert.equal(currentTrialPatients(trial).length, count);
    const interval = count < 3 ? 120 : 60;
    const arrivals = Array.from({ length: 600 / interval - 1 }, (_, index) => interval * (index + 1));
    assert.deepEqual(trial.roster.slice(count).map(({ arrival }) => arrival / ticksPerSecond), arrivals);
    advanceTriageTrial(trial, rules, interval * ticksPerSecond - 1);
    assert.equal(currentTrialPatients(trial).length, count);
    advanceTriageTrial(trial, rules, 1);
    assert.equal(currentTrialPatients(trial).length, count + 1);
    advanceTriageTrial(trial, rules, trialDuration);
    assert.equal(trial.tick, trialDuration);
    assert.equal(currentTrialPatients(trial).length, count + arrivals.length);
  }
});

const traumaKit = { medical: { kind: 'TraumaKit', heal: 1200, ticks: 0, count: 10 } };
const burnKit = { medical: { kind: 'BurnKit', heal: 1200, ticks: 0, count: 10 } };
const limbs = ['chest', 'head', 'groin', 'left-leg', 'right-arm'];

function treatWounds(patient, burnUses = limbs.length) {
  for (const zone of limbs) assert(startTrainingAction(patient, rules, 'trauma', zone, traumaKit).fieldTreatment);
  for (const zone of limbs.slice(0, burnUses)) {
    assert(startTrainingAction(patient, rules, 'burn', zone, burnKit).fieldTreatment);
  }
}

function operateAndRevive(trial, patient, defib) {
  const dose = { trainingDose: { reagent: epi, amount: 525, transfer: 525, oral: false } };
  administerTrainingDose(patient, dose, rules);
  for (const op of Object.values(heartOperations)) {
    const tool = { surgeryTools: { [op.toolClass]: 100 } };
    assert(startTrainingAction(patient, rules, 'tool', 'chest', tool).started);
    advanceTriageTrial(trial, rules, patient.action.ticks);
  }
  assert(startTrainingAction(patient, rules, 'defib', 'chest', defib).started);
  advanceTriageTrial(trial, rules, rules.defib.ticks);
}

test('Hard starts with severe damage and a playable but tight three-surgery opening', () => {
  for (const seed of ['benchmark', 'hard choices', 'orthopedics']) {
    const trial = createTriageTrial('hard', seed, rules);
    const initial = currentTrialPatients(trial).sort((a, b) => a.patient.reviveUntil - b.patient.reviveUntil);
    const defib = { charges: 15, ready: true };
    for (const { patient } of initial) {
      assert.match(startTrainingAction(patient, rules, 'defib', 'chest', defib).message, /Heart is broken/);
      const trauma = patient.limbs.reduce((sum, limb) => sum + limb.brute + limb.burn, 0);
      assert(trauma > 20000 + 2 * (rules.defib.heal + rules.tuning.EpiBonusCenti));
      treatWounds(patient, 3);
      operateAndRevive(trial, patient, defib);
      assert(!patient.dead);
    }
    assert.equal(trialScore(trial).saved, 3);
    assert.equal(trial.tick, 1965);
    assert(initial[2].patient.reviveUntil / ticksPerSecond - trial.tick / ticksPerSecond < 15);
  }
});

test('Impossible overloads the earliest CPR and surgery schedule, while an opening rescue is feasible', () => {
  const trial = createTriageTrial('impossible', 'benchmark', rules);
  const initial = currentTrialPatients(trial);
  const latestDeadline = Math.max(...initial.map(({ patient }) => patient.reviveUntil));
  const cprTime = rules.tuning.CprDoAfterTicks;
  const cprExtension = rules.tuning.CprExtendSeconds * ticksPerSecond;
  const patient = initial.find(({ patient }) => patient.reviveUntil === latestDeadline).patient;
  assert(startTrainingAction(patient, rules, 'cpr', 'chest').started, 'a broken heart can still receive bridging CPR');
  patient.action = null;
  treatWounds(patient);
  operateAndRevive(trial, patient, { charges: 15, ready: true });
  assert(!patient.dead);
  const earliestRescue = trial.tick;
  assert.equal(earliestRescue, 655);
  const checkpoint = 52 * ticksPerSecond;
  assert(checkpoint < patient.unconsciousUntil, 'no revived helper can act before the checkpoint');
  assert(currentTrialPatients(trial).length === 4 && checkpoint < trial.roster[4].arrival);
  assert(2 * earliestRescue > checkpoint, 'at most one surgery and shock can finish by the checkpoint');
  const extensionsPerPatient = Math.ceil((checkpoint + 1 - latestDeadline) / cprExtension);
  assert(earliestRescue + 3 * cprTime * extensionsPerPatient > checkpoint, 'one rescue leaves too little time to extend the other three');
  assert(4 * cprTime > cprExtension, 'delaying the first rescue increases CPR work faster than available time');
  assert(earliestRescue + 4 * cprTime * (checkpoint - latestDeadline) / cprExtension > checkpoint,
    'even continuous fractional CPR cannot preserve all four until a first rescue after the checkpoint');
});

test('a conscious helper performs CPR while another patient is treated and stops after revival', () => {
  const trial = createTriageTrial('medium', 'helper test', rules);
  const [helper] = currentTrialPatients(trial).filter(({ patient }) => !patient.dead);
  const [target] = currentTrialPatients(trial).filter(({ patient }) => patient.dead);
  const initial = target.patient.reviveUntil;
  assert.match(assignTrialCpr(trial, target, helper).message, /will perform CPR/);
  advanceTriageTrial(trial, rules, rules.tuning.CprDoAfterTicks + 1);
  assert.equal(target.patient.reviveUntil, initial + 7 * ticksPerSecond);
  treatWounds(target.patient);
  assert(startTrainingAction(target.patient, rules, 'defib', 'chest', { charges: 15, ready: true }).started);
  advanceTriageTrial(trial, rules, rules.defib.ticks + 20 * ticksPerSecond);
  assert.equal(helper.assignment, null);
  assert.equal(trialScore(trial).saved, 1);
  assert.match(sendTrialPatient(trial, helper).message, /returned to the frontline/);
  assert.match(sendTrialPatient(trial, target).message, /returned to the frontline/);
  advanceTriageTrial(trial, rules, 60 * ticksPerSecond);
  assert.equal(trialScore(trial).gunTicks / (60 * ticksPerSecond), 2);
});
