import assert from 'node:assert/strict';
import test from 'node:test';
import {
  administerTrainingDose, advanceMedicalSimulation, createMedicalSimulation, medicalSimulationScan,
  medicineTimeline, revivalBlock, reviveSecondsRemaining, startTrainingAction,
} from '../src/medical-simulation.js';

const bicaridine = 'Reagent.Medical.Bicaridine';
const coagulex = 'Reagent.Medical.Coagulex';
const dexalinPlus = 'Reagent.Medical.Dexalinp';
const rules = {
  tuning: {
    NaturalHealCenti: 10, TreatedHealCenti: 37, AutohealCutoffCenti: 1500, OxygenRecoveryCenti: 67,
    StomachAbsorbTicks: 200, ReviveGraceSeconds: 300, CprDoAfterTicks: 80, CprExtendSeconds: 7,
    CprCooldownSeconds: 7, EpiBonusCenti: 2000,
  },
  reagents: {
    [bicaridine]: { name: 'Bicaridine', metabolism: 20, overdose: 3000, critical: 5000, properties: { Neogenetic: 200 } },
    [coagulex]: { name: 'Coagulex', metabolism: 20, overdose: 3000, critical: 5000,
      properties: { Hemostatic: 100, Veinmending: 100 } },
    [dexalinPlus]: { name: 'Dexalin Plus', metabolism: 20, overdose: 1500, critical: 2500, properties: { Oxygenating: 600 } },
  },
  defib: { heal: 1200, ticks: 140 },
};

function dose(patient, reagent, { oral = false, amount = 1500 } = {}) {
  return administerTrainingDose(patient, { trainingDose: { reagent, oral, amount, transfer: amount } }, rules);
}

test('oral doses stay out of Chemical Contents until the metabolism pass after absorption', () => {
  const patient = createMedicalSimulation('medicine', rules);
  advanceMedicalSimulation(patient, rules, 1);
  dose(patient, bicaridine, { oral: true });
  advanceMedicalSimulation(patient, rules, 199);
  assert.equal(medicalSimulationScan(patient, rules).reagents.length, 0);
  assert.equal(medicineTimeline(patient, rules)[0].pending, 15);
  advanceMedicalSimulation(patient, rules, 40);
  assert.equal(patient.contents[bicaridine], 1480);
  assert.equal(medicineTimeline(patient, rules)[0].healed, '1.00 brute');
});

test('a second pill resets absorption for the stomach, and dose size changes duration', () => {
  const patient = createMedicalSimulation('medicine', rules);
  dose(patient, bicaridine, { oral: true });
  advanceMedicalSimulation(patient, rules, 190);
  dose(patient, bicaridine, { oral: true });
  advanceMedicalSimulation(patient, rules, 170);
  assert.equal(patient.contents[bicaridine], undefined);
  advanceMedicalSimulation(patient, rules, 40);
  assert.equal(patient.contents[bicaridine], 2980);
  assert.equal(medicineTimeline(patient, rules)[0].healed, '1.00 brute');
  assert.equal(medicineTimeline(patient, rules)[0].clearsIn, 298);
});

test('injectors are visible immediately, critical overdose flags have strict boundaries', () => {
  const patient = createMedicalSimulation('medicine', rules);
  dose(patient, bicaridine, { amount: 3000 });
  assert.equal(medicalSimulationScan(patient, rules).reagents[0].overdose, '');
  dose(patient, bicaridine, { amount: 2000 });
  assert.equal(medicalSimulationScan(patient, rules).reagents[0].overdose, 'Overdose');
  dose(patient, bicaridine, { amount: 1 });
  assert.equal(medicalSimulationScan(patient, rules).reagents[0].overdose, 'Critical overdose');
  const toxin = patient.toxin;
  advanceMedicalSimulation(patient, rules, 40);
  assert(patient.toxin > toxin);
});

test('Dexalin Plus clears oxygen damage each pass while Coagulex suppresses bleeding and repairs IB', () => {
  const patient = createMedicalSimulation('medicine', rules);
  dose(patient, dexalinPlus, { amount: 100 });
  dose(patient, coagulex);
  const torso = patient.limbs[0];
  const blood = patient.blood;
  advanceMedicalSimulation(patient, rules, 40);
  assert.equal(patient.oxygen, 0);
  assert.equal(torso.internal, 262);
  advanceMedicalSimulation(patient, rules, 40);
  assert.equal(torso.internal, 0);
  assert.equal(patient.blood, blood);
  assert(patient.limbs.some((limb) => limb.external));
});

test('CPR consumes four game seconds, extends revival by seven, and respects the cooldown', () => {
  const patient = createMedicalSimulation('revival', rules);
  assert.equal(reviveSecondsRemaining(patient), 300);
  assert(startTrainingAction(patient, rules, 'cpr', 'chest').started);
  advanceMedicalSimulation(patient, rules, 79);
  assert.equal(patient.reviveUntil, 6000);
  assert.equal(reviveSecondsRemaining(patient), 297);
  advanceMedicalSimulation(patient, rules, 1);
  assert.equal(patient.reviveUntil, 6140);
  assert.equal(reviveSecondsRemaining(patient), 303);
  assert.match(startTrainingAction(patient, rules, 'cpr', 'chest').message, /ready in 7/);
  advanceMedicalSimulation(patient, rules, 6060);
  assert.equal(reviveSecondsRemaining(patient), 0);
  assert.match(revivalBlock(patient), /Gone forever/);
});

test('corpse drug contents stay fixed until defibrillation restores metabolism', () => {
  const patient = createMedicalSimulation('revival', rules);
  const baseline = patient.contents[bicaridine];
  assert(startTrainingAction(patient, rules, 'defib', 'chest', { charges: 15 }).started);
  advanceMedicalSimulation(patient, rules, 139);
  assert(patient.dead);
  assert.equal(patient.contents[bicaridine], baseline);
  advanceMedicalSimulation(patient, rules, 1);
  assert(!patient.dead);
  assert.equal(reviveSecondsRemaining(patient), 0);
  assert.equal(medicalSimulationScan(patient, rules).patientStatus, 'Unconscious');
  advanceMedicalSimulation(patient, rules, 20);
  assert.equal(patient.contents[bicaridine], baseline - 20);
});

test('suture runs timed passes for half the starting limb damage, then locks that track', () => {
  const patient = createMedicalSimulation('revival', rules);
  const item = { suture: { track: 'brute', heal: 1000, ticks: 50 } };
  const torso = patient.limbs[0];
  assert(startTrainingAction(patient, rules, 'line', 'chest', item).started);
  advanceMedicalSimulation(patient, rules, 49);
  assert.equal(torso.brute, 7400);
  advanceMedicalSimulation(patient, rules, 151);
  assert.equal(torso.brute, 3700);
  assert.equal(torso.external, 0);
  assert(!startTrainingAction(patient, rules, 'line', 'chest', item).started);
});

test('a scalpel can initiate surgery on a closed site without a scan or prerequisite treatment', () => {
  const baseOperation = { zones: ['All'], priority: 5, ticks: 60, require: [], requireAny: [], block: [], set: [], clear: [] };
  const surgicalRules = {
    ...rules,
    surgeryOperations: {
      InciseSkin: { ...baseOperation, label: 'Incise Skin', toolClass: 'Incision', block: ['SkinCut', 'SkinOpen'],
        set: ['SkinCut', 'VesselsUnclamped'], incise: true },
      RetractSkin: { ...baseOperation, label: 'Retract Skin', toolClass: 'Retract', require: ['SkinCut'],
        set: ['SkinOpen'], clear: ['SkinCut'] },
    },
  };
  const patient = createMedicalSimulation('revival', surgicalRules);
  const scalpel = { name: 'scalpel', surgeryTools: { Incision: 100, Retract: 180 } };
  assert(startTrainingAction(patient, surgicalRules, 'scalpel', 'left-leg', scalpel).started);
  advanceMedicalSimulation(patient, surgicalRules, 78);
  assert.equal(medicalSimulationScan(patient, surgicalRules).surgeryFindings.length, 0);
  advanceMedicalSimulation(patient, surgicalRules, 1);
  assert.equal(patient.limbs.find(({ id }) => id === 'left-leg').external, 12);
  assert.deepEqual(medicalSimulationScan(patient, surgicalRules).surgeryFindings[0], {
    zone: 'Left leg', state: 'Cut · Unclamped', operations: ['RetractSkin'],
  });
  assert(startTrainingAction(patient, surgicalRules, 'scalpel', 'left-leg', scalpel).started);
  assert.equal(patient.action.ticks, 143);
  advanceMedicalSimulation(patient, surgicalRules, 143);
  assert.equal(medicalSimulationScan(patient, surgicalRules).surgeryFindings[0].state, 'Open · Unclamped');
  assert(!startTrainingAction(patient, surgicalRules, 'scalpel', 'left-leg', scalpel).started);
  assert(startTrainingAction(patient, surgicalRules, 'scalpel', 'chest', scalpel).started);
});

test('the medicine log reports starting reagents and actual per-cycle consumption and healing', () => {
  const patient = createMedicalSimulation('medicine', rules);
  patient.contents[bicaridine] = 25;
  assert.equal(medicineTimeline(patient, rules)[0].blood, 0.25);
  advanceMedicalSimulation(patient, rules, 39);
  assert.equal(medicineTimeline(patient, rules)[0].lastSpent, 0);
  advanceMedicalSimulation(patient, rules, 1);
  assert.equal(medicineTimeline(patient, rules)[0].lastSpent, 0.2);
  assert.equal(medicineTimeline(patient, rules)[0].lastHealed, '1.00 brute');
  advanceMedicalSimulation(patient, rules, 40);
  assert.equal(medicineTimeline(patient, rules)[0].lastSpent, 0.05);
  assert.equal(medicineTimeline(patient, rules)[0].blood, 0);
  assert.equal(medicineTimeline(patient, rules)[0].healed, '2.00 brute');
});

test('CPR reduces oxygen damage on an unconscious living patient without changing a revive window', () => {
  const patient = createMedicalSimulation('medicine', rules);
  patient.unconsciousUntil = 200;
  patient.oxygen = 3000;
  assert(startTrainingAction(patient, rules, 'cpr', 'chest').started);
  advanceMedicalSimulation(patient, rules, 80);
  assert.equal(patient.message, 'CPR reduced oxygen damage.');
  assert.equal(patient.reviveUntil, null);
  assert.equal(patient.oxygen, 3000 - 1000 - 2 * rules.tuning.OxygenRecoveryCenti);
});
