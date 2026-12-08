import assert from 'node:assert/strict';
import test from 'node:test';
import {
  administerTrainingDose, advanceMedicalSimulation, createMedicalSimulation, medicalSimulationScan,
  medicineTimeline, revivalBlock, reviveSecondsRemaining, startTrainingAction,
} from '../src/medical-simulation.js';

const bicaridine = 'Reagent.Medical.Bicaridine';
const coagulex = 'Reagent.Medical.Coagulex';
const dexalinPlus = 'Reagent.Medical.Dexalinp';
const osteracil = 'Reagent.Medical.Osteracil';
const ketamine = 'Reagent.Ketamine';
const oxycodone = 'Reagent.Medical.Oxycodone';
const alkysine = 'Reagent.Medical.Alkysine';
const imidazoline = 'Reagent.Medical.Imidazoline';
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
    [osteracil]: { name: 'Osteracil', metabolism: 4, overdose: 3000, critical: 5000, properties: { Bonemending: 250 } },
    [ketamine]: { name: 'Ketamine', metabolism: 20, overdose: 1500, critical: 2500, properties: { Painkilling: 200, Sedative: 1000 } },
    [oxycodone]: { name: 'Oxycodone', metabolism: 10, overdose: 2000, critical: 3000, properties: { Painkilling: 300 } },
    [alkysine]: { name: 'Alkysine', metabolism: 5, overdose: 3000, critical: 5000, properties: { Neuropeutic: 200 } },
    [imidazoline]: { name: 'Imidazoline', metabolism: 20, overdose: 3000, critical: 5000, properties: { Oculopeutic: 200 } },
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
  const defibrillator = { charges: 15, ready: false };
  assert.match(startTrainingAction(patient, rules, 'defib', 'chest', defibrillator).message, /ready it first/);
  defibrillator.ready = true;
  assert(startTrainingAction(patient, rules, 'defib', 'chest', defibrillator).started);
  advanceMedicalSimulation(patient, rules, 139);
  assert.equal(defibrillator.charges, 15);
  assert(patient.dead);
  assert.equal(patient.contents[bicaridine], baseline);
  advanceMedicalSimulation(patient, rules, 1);
  assert(!patient.dead);
  assert(patient.lying);
  assert.equal(defibrillator.charges, 14);
  assert(patient.organs.Heart >= 3 && patient.organs.Heart <= 5);
  assert.equal(reviveSecondsRemaining(patient), 0);
  assert.equal(medicalSimulationScan(patient, rules).patientStatus, 'Unconscious');
  advanceMedicalSimulation(patient, rules, 20);
  assert.equal(patient.contents[bicaridine], baseline - 20);
});

test('a standing patient accepts medicine but needs to lie down for surgery', () => {
  const surgicalRules = { ...rules, surgeryOperations: {
    InciseSkin: { label: 'Incise Skin', priority: 5, toolClass: 'Incision', zones: ['All'],
      ticks: 60, require: [], requireAny: [], block: [], set: ['SkinCut'], clear: [] },
  } };
  const patient = createMedicalSimulation('medicine', surgicalRules);
  assert(!patient.lying);
  const scalpel = { name: 'scalpel', surgeryTools: { Incision: 100 } };
  assert.match(startTrainingAction(patient, surgicalRules, 'scalpel', 'chest', scalpel).message, /Lay the patient down/);
  assert.equal(dose(patient, bicaridine).amount, 1500);
  patient.lying = true;
  assert(startTrainingAction(patient, surgicalRules, 'scalpel', 'chest', scalpel).started);
});

test('dual-use trauma kits treat brute wounds with no open operation on standing and downed patients', () => {
  for (const caseId of ['medicine', 'revival']) {
    const patient = createMedicalSimulation(caseId, rules);
    const limb = patient.limbs.find(({ id }) => id === 'chest');
    const damage = limb.brute;
    limb.external = 50;
    limb.bleedCycles = 30;
    const kit = { name: 'trauma kit', medical: { kind: 'TraumaKit', heal: 1200, ticks: 0, count: 10 },
      surgeryTools: { OrganRepair: 100 }, surgeryStack: 10 };
    assert(startTrainingAction(patient, rules, 'trauma', 'chest', kit).fieldTreatment);
    assert.equal(limb.brute, damage - 1200);
    assert.equal(limb.external, 0);
    assert(limb.bandaged);
    assert(!startTrainingAction(patient, rules, 'trauma', 'chest', kit).started);
  }
});

test('surgical line can stitch a field wound on a standing patient', () => {
  const patient = createMedicalSimulation('medicine', rules);
  const item = { name: 'surgical line', surgeryTools: { MendVessel: 140, Suture: 100 },
    suture: { track: 'brute', heal: 1000, ticks: 50 } };
  assert(startTrainingAction(patient, rules, 'line', 'chest', item).started);
  assert.equal(patient.action.kind, 'suture');
});

test('Osteracil mends a leg in 180 splinted visits including the last fractional dose', () => {
  const patient = createMedicalSimulation('medicine', rules);
  patient.blood = 56000;
  for (const injury of patient.limbs) Object.assign(injury, { external: 0, internal: 0 });
  const limb = patient.limbs.find(({ id }) => id === 'right-leg');
  const fracture = () => medicalSimulationScan(patient, rules).limbFindings.find(({ zone }) => zone === 'Right leg').fracture;
  assert.deepEqual(fracture(), { seconds: 600, additional: 12 });
  limb.splinted = true;
  assert.deepEqual(fracture(), { seconds: 360, additional: 7.2 });
  dose(patient, osteracil, { amount: 717 });
  advanceMedicalSimulation(patient, rules, 179 * 40);
  assert(limb.broken);
  assert.equal(patient.contents[osteracil], 1);
  advanceMedicalSimulation(patient, rules, 40);
  assert(!limb.broken);
  assert(!limb.splinted);
});

test('Ketamine knockout uses its own pre-metabolism amount, independent of Oxycodone', () => {
  for (const [amount, expected] of [[800, 0], [1000, 120]]) {
    const patient = createMedicalSimulation('medicine', rules);
    dose(patient, ketamine, { amount });
    dose(patient, oxycodone, { amount: 1000 });
    advanceMedicalSimulation(patient, rules, 40);
    assert.equal(patient.unconsciousUntil, expected);
    assert.equal(patient.contents[ketamine], amount - 20);
  }
});

test('Alkysine and Imidazoline apply different organ healing and metabolism rates', () => {
  const patient = createMedicalSimulation('medicine', rules);
  dose(patient, alkysine, { oral: true, amount: 100 });
  dose(patient, imidazoline, { oral: true, amount: 100 });
  advanceMedicalSimulation(patient, rules, 200);
  assert.deepEqual(patient.organs, { Heart: 0, Brain: 9, Eyes: 5 });
  assert.equal(patient.contents[alkysine], 95);
  assert.equal(patient.contents[imidazoline], 80);
  assert.equal(medicineTimeline(patient, rules).find(({ name }) => name === 'Alkysine').lastHealed, '3.00 brain');
});

test('chest organ repair removes a broken-heart revival blocker', () => {
  const surgeryRules = { ...rules, surgeryOperations: {
    OrganRepairChest: {
      label: 'Organ Rejuvenation', toolClass: 'OrganRepair', priority: 4, ticks: 90,
      zones: ['Chest'], require: ['BoneOpen'], requireAny: [], block: [], set: [], clear: [],
      healsCavityOrgan: true, cavityOrgans: ['Heart', 'Lungs', 'Liver'],
    },
  } };
  const patient = createMedicalSimulation('revival', surgeryRules);
  patient.organs.Heart = 30;
  patient.surgery.chest = ['BoneOpen'];
  assert.match(revivalBlock(patient), /Heart is broken/);
  const kit = { name: 'Trauma kit', surgeryTools: { OrganRepair: 100 }, surgeryStack: 10,
    medical: { kind: 'TraumaKit', heal: 1200, ticks: 0, count: 10 } };
  const result = startTrainingAction(patient, surgeryRules, 'trauma', 'chest', kit);
  assert(result.started);
  assert(!result.fieldTreatment);
  advanceMedicalSimulation(patient, surgeryRules, patient.action.ticks);
  assert.equal(patient.organs.Heart, 0);
  assert.equal(kit.surgeryStack, 10);
  assert.equal(revivalBlock(patient), '');
});

test('combining painkillers uses the strongest reduction for the pain oxygen penalty', () => {
  const patient = createMedicalSimulation('medicine', rules);
  patient.blood = 56000;
  patient.oxygen = 0;
  for (const limb of patient.limbs) Object.assign(limb, { brute: 0, burn: 0, external: 0, internal: 0, broken: false });
  patient.limbs[0].brute = 13000;
  for (const limb of patient.limbs.slice(1, 4)) limb.broken = true;
  dose(patient, ketamine, { amount: 500 });
  dose(patient, oxycodone, { amount: 500 });
  advanceMedicalSimulation(patient, rules, 40);
  assert.equal(patient.oxygen, 20);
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
