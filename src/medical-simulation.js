import { fractureProgressPerCycle, fractureTargets, medicineHealing, overdoseLevel, splintedFractureProgress } from './medical-dosing.js';
import { finishSurgery, prepareSurgery, surgeryFinding } from './medical-surgery.js';

// Gruntz simulation ticks and human limb caps from the installed game.
export const ticksPerSecond = 20;
const cycleTicks = 40;
const normalBlood = 56000;
const fatalBlood = 12200;
const deathHealth = -10000;
const osteracilId = 'Reagent.Medical.Osteracil';
const humanLimbs = [
  ['chest', 'Torso', 20000], ['head', 'Head', 6000], ['groin', 'Groin', 20000],
  ['left-arm', 'Left arm', 3500], ['right-arm', 'Right arm', 3500], ['left-hand', 'Left hand', 3000],
  ['right-hand', 'Right hand', 3000], ['left-leg', 'Left leg', 3500], ['right-leg', 'Right leg', 3500],
  ['left-foot', 'Left foot', 3000], ['right-foot', 'Right foot', 3000],
];

// Starting wounds are repeatable training fixtures. Hidden bleed rates are not available in HF2 screenshots.
const cases = {
  revival: {
    name: 'Vega North', dead: true, blood: 55500, toxin: 0, oxygen: 0,
    limbs: {
      chest: [7400, 0, 140, 530, true], head: [6000, 0, 180, 0, true], groin: [1200, 0, 60],
      'right-arm': [1540, 0, 90], 'left-leg': [2770, 0, 160, 0, true], 'right-leg': [1650, 0, 110],
    },
    bloodContents: { Tricordrazine: 714, Meralyne: 750, Bicaridine: 783, 'Dexalin Plus': 24 },
  },
  medicine: {
    name: 'Ellis Ward', dead: false, blood: 49280, toxin: 800, oxygen: 1500,
    organs: { Brain: 12, Eyes: 6 },
    limbs: { chest: [2400, 750, 0, 530], 'left-arm': [1750, 1800, 140], 'right-leg': [2050, 0, 190, 0, true] },
  },
};

export function createMedicalSimulation(caseId, rules, random = Math.random) {
  const fixture = typeof caseId === 'string' ? cases[caseId] : caseId;
  return {
    name: fixture.name, tick: 0, random, dead: fixture.dead, lying: fixture.dead, blood: fixture.blood, toxin: fixture.toxin, oxygen: fixture.oxygen,
    reviveUntil: fixture.dead ? fixture.reviveTicks ?? rules.tuning.ReviveGraceSeconds * ticksPerSecond : null,
    cprReady: 0, unconsciousUntil: 0, stun: 0, action: null, message: '',
    absorbAt: null, stomach: {}, ledger: {}, surgery: {},
    organs: { Heart: 0, Brain: 0, Eyes: 0, ...fixture.organs },
    contents: Object.fromEntries(Object.entries(rules.reagents)
      .filter(([, reagent]) => fixture.bloodContents?.[reagent.name])
      .map(([id, reagent]) => [id, fixture.bloodContents[reagent.name]])),
    limbs: humanLimbs.map(([id, zone, cap]) => {
      const [brute = 0, burn = 0, external = 0, internal = 0, broken = false] = fixture.limbs[id] || [];
      return { id, zone, cap, brute, burn, external, internal, broken, splinted: false, bandaged: false,
        salved: false, sutured: { brute: false, burn: false }, bleedCycles: external ? 32 : 0,
        mendProgress: 0, mendTarget: fractureTargets[id] * splintedFractureProgress };
    }),
  };
}

const add = (store, id, amount) => { store[id] = (store[id] || 0) + amount; };
const total = (patient, track) => patient.limbs.reduce((sum, limb) => sum + limb[track], 0);
const effective = (patient) => 10000 - total(patient, 'brute') - total(patient, 'burn') - patient.toxin - patient.oxygen;
const tenths = (count) => Math.round(count / 10) / 10;
export const gameSeconds = (ticks) => Math.max(0, Math.ceil(ticks / ticksPerSecond));
export const reviveSecondsRemaining = (patient) => patient?.dead ? gameSeconds(patient.reviveUntil - patient.tick) : 0;
const unconscious = (patient) => patient.unconsciousUntil > patient.tick || patient.oxygen >= 5000;
const canHelpBreathing = (patient) => !patient.dead && unconscious(patient) && patient.oxygen > 0;
export const isConscious = (patient) => !patient.dead && !unconscious(patient) && effective(patient) > -5000;

function painReduction(patient, reagents) {
  return Object.keys(patient.contents).reduce((strongest, id) => {
    const properties = reagents[id].properties;
    return Math.max(strongest, (properties.Painkilling || 0) * 20, (properties.Cardiostabilizing || 0) * 10);
  }, 0);
}

function mendFractures(patient, reagents) {
  const potency = Math.max(0, ...Object.keys(patient.contents).map((id) => reagents[id].properties.Bonemending || 0));
  if (!potency) return;
  for (const limb of patient.limbs) {
    if (!limb.broken) continue;
    limb.mendProgress += fractureProgressPerCycle(limb.splinted, potency);
    if (limb.mendProgress < limb.mendTarget) continue;
    limb.mendProgress = 0;
    limb.broken = false;
    limb.splinted = false;
  }
}

function painPercent(patient, reagents) {
  const injuries = total(patient, 'brute') + Math.floor(total(patient, 'burn') * 12 / 10) + Math.floor(patient.toxin * 3 / 2);
  const fractures = patient.limbs.reduce((sum, limb) => sum + (limb.broken ? (limb.splinted ? 1000 : 2500) : limb.splinted ? 1500 : 0), 0);
  const incisions = Object.values(patient.surgery).filter((gates) => gates.includes('SkinOpen') || gates.includes('SkinCut')).length;
  return Math.floor(Math.max(0, Math.min(20000, injuries + fractures + incisions * 2500) - painReduction(patient, reagents)) / 200);
}

function healLimbs(patient, track, requested) {
  const damage = total(patient, track);
  const heal = Math.min(damage, requested);
  if (!heal) return 0;
  let remainder = heal;
  for (const limb of patient.limbs) {
    const share = Math.floor(heal * limb[track] / damage);
    limb[track] -= share;
    remainder -= share;
  }
  while (remainder > 0) {
    const limb = patient.limbs.reduce((worst, candidate) => candidate[track] > worst[track] ? candidate : worst);
    const share = Math.min(remainder, limb[track]);
    limb[track] -= share;
    remainder -= share;
  }
  return heal;
}

function reduceTrack(patient, track, amount) {
  const reduction = Math.min(patient[track], amount);
  patient[track] -= reduction;
  return reduction;
}

function reconcile(patient, tuning) {
  if (unconscious(patient)) patient.lying = true;
  if (!patient.dead && (effective(patient) <= deathHealth || patient.blood <= fatalBlood)) {
    patient.dead = true;
    patient.lying = true;
    patient.reviveUntil = patient.tick + tuning.ReviveGraceSeconds * ticksPerSecond;
    patient.cprReady = 0;
    patient.message = 'The patient died. Check the HF2 for the revive window.';
  }
}

function healNaturally(limb, track, treated, tuning) {
  const heal = limb[treated] ? tuning.TreatedHealCenti
    : limb[track] <= tuning.AutohealCutoffCenti ? tuning.NaturalHealCenti : 0;
  limb[track] = Math.max(0, limb[track] - heal);
  if (!limb[track]) limb[treated] = false;
}

function runHealthCycle(patient, rules) {
  const { tuning, reagents } = rules;
  const properties = new Set(Object.keys(patient.contents).flatMap((id) => Object.keys(reagents[id].properties)));
  let bloodLoss = 0;
  let bleeding = false;
  for (const limb of patient.limbs) {
    if (limb.external) {
      bleeding = true;
      if (!properties.has('Hemostatic')) bloodLoss += limb.external;
      if (--limb.bleedCycles === 0) limb.external = 0;
    }
    if (properties.has('Veinmending')) limb.internal = Math.max(0, limb.internal - 268);
    else bloodLoss += limb.internal;
    healNaturally(limb, 'brute', 'bandaged', tuning);
    healNaturally(limb, 'burn', 'salved', tuning);
  }
  patient.blood = Math.max(0, patient.blood - bloodLoss);
  if (!bleeding && !patient.limbs.some((limb) => limb.internal)) patient.blood = Math.min(normalBlood, patient.blood + 10);

  const bloodDeficit = 100 - Math.floor(patient.blood / 560);
  const bloodOxygen = patient.blood <= 22400 ? 800 : patient.blood <= 33600 ? 300
    : patient.blood <= 50100 && patient.oxygen < bloodDeficit * 50 ? bloodDeficit * 20 : 0;
  const criticalOxygen = effective(patient) <= -5000 && !properties.has('Oxygenating') ? 100 : 0;
  const pain = painPercent(patient, reagents);
  const painOxygen = properties.has('Cardiostabilizing') || pain < 70 ? 0 : pain >= 80 ? 100 : 20;
  if (patient.blood <= 22400) patient.toxin += 300;
  const oxygenGain = bloodOxygen + criticalOxygen + painOxygen;
  patient.oxygen = Math.max(0, patient.oxygen + oxygenGain - (oxygenGain ? 0 : tuning.OxygenRecoveryCenti));
  reconcile(patient, tuning);
}

function addLimbDamage(patient, track, amount) {
  // The training patient has no armor, surgical positioning, or wound rolls.
  // Untargeted drug damage starts at the torso.
  for (const limb of patient.limbs) {
    const delta = Math.min(amount, limb.cap - limb[track]);
    if (!delta) continue;
    limb[track] += delta;
    limb.sutured[track] = false;
    limb[track === 'brute' ? 'bandaged' : 'salved'] = false;
    amount -= delta;
    if (!amount) break;
  }
}

const ledgerEntry = (patient, id) => patient.ledger[id] ??= { given: 0, spent: 0, lastSpent: 0, lastHealed: {}, healed: {} };

function metabolize(patient, rules) {
  patient.stun = Math.max(0, patient.stun - 300);
  for (const [id, amount] of Object.entries(patient.contents).sort(([a], [b]) => a.localeCompare(b))) {
    const reagent = rules.reagents[id];
    const effects = reagent.properties;
    const healing = medicineHealing(effects);
    const oxygen = Math.floor((effects.Oxygenating || 0) / 2);
    const healed = {
      brute: healLimbs(patient, 'brute', healing.brute),
      burn: healLimbs(patient, 'burn', healing.burn),
      toxin: reduceTrack(patient, 'toxin', healing.toxin),
      oxygen: reduceTrack(patient, 'oxygen', healing.oxygen),
    };
    if (healing.brain) healed.brain = reduceTrack(patient.organs, 'Brain', healing.brain / 100) * 100;
    if (healing.eyes) healed.eyes = reduceTrack(patient.organs, 'Eyes', healing.eyes / 100) * 100;
    if (effects.Sedative > 0 && amount >= effects.Sedative) {
      patient.unconsciousUntil = Math.max(patient.unconsciousUntil, patient.tick + 80);
    }
    const dose = ledgerEntry(patient, id);
    for (const [track, value] of Object.entries(healed)) add(dose.healed, track, value);
    dose.lastHealed = healed;

    const overdose = overdoseLevel(reagent, amount);
    if (overdose) {
      if (effects.Cardiostabilizing) {
        patient.stun += 6000;
        if (patient.stun >= 10000) {
          patient.stun = 9900;
          patient.unconsciousUntil = Math.max(patient.unconsciousUntil, patient.tick + 400);
        }
      }
      const brute = Math.floor((effects.Neogenetic || 0) / 2);
      const burn = Math.floor((effects.Anticorrosive || 0) / 2);
      addLimbDamage(patient, 'burn', brute);
      addLimbDamage(patient, 'brute', burn);
      patient.toxin += Math.floor((effects.Antitoxic || 0) / 2);
      if (overdose === 'Critical overdose') {
        addLimbDamage(patient, 'burn', 5 * brute);
        addLimbDamage(patient, 'brute', 5 * burn + oxygen);
        patient.toxin += 2 * brute + 5 * burn + 2 * oxygen;
      }
    }
    dose.lastSpent = Math.min(amount, reagent.metabolism);
    dose.spent += dose.lastSpent;
    if (amount === dose.lastSpent) delete patient.contents[id];
    else patient.contents[id] -= dose.lastSpent;
  }
  reconcile(patient, rules.tuning);
}

export function administerTrainingDose(patient, item, rules) {
  const dose = item?.trainingDose;
  if (!dose?.amount || !dose.transfer) return { message: 'This dose is empty.' };
  if (dose.oral && patient.dead) return { message: 'A deceased patient cannot take a pill.' };
  const amount = Math.min(dose.amount, dose.transfer);
  const { name } = rules.reagents[dose.reagent];
  const ledger = ledgerEntry(patient, dose.reagent);
  ledger.given += amount;
  if (dose.oral) {
    add(patient.stomach, dose.reagent, amount);
    patient.absorbAt = patient.tick + rules.tuning.StomachAbsorbTicks;
  } else {
    add(patient.contents, dose.reagent, amount);
  }
  return { amount, message: dose.oral ? `${name} swallowed. Absorption pending.` : `${name} injected.` };
}

export function revivalWindowBlock(patient) {
  if (!patient.dead) return 'The patient has a pulse.';
  if (patient.reviveUntil <= patient.tick) return 'Gone forever // No treatment possible.';
  if (patient.blood <= fatalBlood) return 'Blood level is too low to revive.';
  return '';
}

export function revivalBlock(patient) {
  return revivalWindowBlock(patient) || (patient.organs.Heart >= 30 ? 'Heart is broken. Repair it before revival.' : '');
}

export function cprBlock(patient) {
  if (!patient.dead) return canHelpBreathing(patient) ? '' : 'CPR needs an unconscious patient with oxygen damage or a revivable body.';
  const blocked = revivalWindowBlock(patient);
  if (blocked) return blocked;
  return patient.cprReady > patient.tick ? `CPR ready in ${gameSeconds(patient.cprReady - patient.tick)} game seconds.` : '';
}

export function applyTrainingCpr(patient, tuning) {
  const blocked = cprBlock(patient);
  if (blocked) return blocked;
  if (!patient.dead) {
    reduceTrack(patient, 'oxygen', tuning.CprOxyHealCenti ?? 1000);
    return 'CPR reduced oxygen damage.';
  }
  patient.reviveUntil += tuning.CprExtendSeconds * ticksPerSecond;
  patient.cprReady = patient.tick + tuning.CprCooldownSeconds * ticksPerSecond;
  return `Chest compressions extended the window by ${tuning.CprExtendSeconds} game seconds.`;
}

export function startTrainingAction(patient, rules, kind, zone, item) {
  if (patient.action) return { message: 'Finish the active treatment first.' };
  const limb = patient.limbs.find(({ id }) => id === zone);
  const surgeryLimb = zone === 'eyes' ? patient.limbs.find(({ id }) => id === 'head') : limb;
  const suture = item?.suture;
  const remaining = suture && limb && !limb.sutured[suture.track] ? Math.floor(limb[suture.track] / 2) : 0;
  const surgery = patient.lying && item?.surgeryTools && surgeryLimb
    && prepareSurgery(patient, rules, zone, surgeryLimb, item, remaining > 0);
  let action;
  if (kind === 'cpr' || kind === 'defib') {
    const blocked = kind === 'cpr' ? cprBlock(patient) : revivalBlock(patient);
    if (blocked) return { message: blocked };
    if (kind === 'defib' && !item?.charges) return { message: 'The defibrillator is out of charges.' };
    if (kind === 'defib' && !item.ready) return { message: 'Click the held defibrillator to ready it first.' };
    const ticks = kind === 'cpr' ? rules.tuning.CprDoAfterTicks : rules.defib.ticks;
    action = { kind, label: kind === 'cpr' ? 'Chest compressions' : 'Charging defibrillator', ticks,
      defibrillator: kind === 'defib' ? item : null };
  } else if (surgery) {
    if (surgery.op.consumesStack && !item.surgeryStack) return { message: `${item.name} is empty.` };
    action = surgery;
  } else if (remaining) {
    const { track, heal, ticks } = suture;
    action = { kind: 'suture', label: `Treating ${limb.zone.toLowerCase()}`, ticks, track, heal, remaining, limb };
  } else if (item?.medical && limb) {
    const { kind: treatment, heal, ticks } = item.medical;
    if (!item.medical.count) return { message: 'This stack is empty.' };
    const untreatedBrute = limb.external || (limb.brute && !limb.bandaged);
    const untreatedBurn = limb.burn && !limb.salved;
    const eligible = {
      Gauze: untreatedBrute,
      TraumaKit: untreatedBrute,
      Ointment: untreatedBurn,
      BurnKit: untreatedBurn,
      Splint: limb.broken && !limb.splinted,
    }[treatment];
    if (!eligible) return { message: `This treatment does not match an untreated finding on the ${limb.zone.toLowerCase()}.` };
    action = { kind: treatment, label: `Treating ${limb.zone.toLowerCase()}`, ticks, heal, limb, fieldTreatment: true };
  } else if (item?.surgeryTools && surgeryLimb) {
    return { message: patient.lying ? `No surgery operation matches ${item.name} on the selected zone right now.`
      : 'Lay the patient down before operating.' };
  } else if (suture && limb) {
    return { message: `There is no untreated ${suture.track} damage to stitch on the ${limb.zone.toLowerCase()}.` };
  } else {
    return { message: 'Choose a treatment tool or medicine in the active hand.' };
  }
  action.due = patient.tick + action.ticks;
  patient.message = '';
  patient.action = action;
  if (!action.ticks) finishAction(patient, rules);
  return { started: true, fieldTreatment: action.fieldTreatment, message: patient.action ? action.label + '…' : patient.message };
}

function finishAction(patient, { tuning, defib, epiReagent, reagents }) {
  const action = patient.action;
  const { kind, limb, heal, track } = action;
  patient.action = null;
  if (kind === 'surgery') {
    finishSurgery(patient, action, painReduction(patient, reagents), !patient.dead && effective(patient) > -5000
      && patient.tick >= patient.unconsciousUntil && patient.oxygen < 5000);
    reconcile(patient, tuning);
  } else if (kind === 'suture') {
    const pass = Math.min(action.remaining, heal);
    limb[track] = Math.max(0, limb[track] - pass);
    action.remaining -= pass;
    if (action.remaining > 0 && limb[track] > 0) {
      action.due += action.ticks;
      patient.action = action;
    } else if (!action.remaining) {
      limb.sutured[track] = true;
      if (track === 'brute') limb.external = 0;
      patient.message = `Finished treating the ${limb.zone.toLowerCase()}.`;
    }
  } else if (kind === 'cpr') {
    patient.message = applyTrainingCpr(patient, tuning);
  } else if (kind === 'defib') {
    const blocked = revivalBlock(patient);
    if (blocked) {
      patient.message = blocked;
    } else {
      action.defibrillator.charges -= 1;
      if (!action.defibrillator.charges) action.defibrillator.ready = false;
      let amount = defib.heal;
      if (patient.contents[epiReagent] >= 100) {
        patient.contents[epiReagent] -= 100;
        if (!patient.contents[epiReagent]) delete patient.contents[epiReagent];
        amount += tuning.EpiBonusCenti;
      }
      healLimbs(patient, 'brute', amount);
      healLimbs(patient, 'burn', amount);
      reduceTrack(patient, 'toxin', amount);
      patient.oxygen = 0;
      const revived = effective(patient) > deathHealth;
      if (revived || patient.random() < 0.25) {
        patient.organs.Heart = Math.min(200, patient.organs.Heart + 3 + Math.floor(patient.random() * 3));
      }
      if (revived) {
        patient.dead = false;
        patient.lying = true;
        patient.reviveUntil = null;
        patient.unconsciousUntil = patient.tick + 400;
        patient.message = 'Defibrillation successful. Vital signs returned.';
      } else {
        patient.message = 'Defibrillation failed. Vital signs are too weak.';
      }
    }
  } else {
    if (kind === 'Splint') limb.splinted = true;
    if (kind === 'TraumaKit' || kind === 'Gauze') {
      limb.brute = Math.max(0, limb.brute - heal);
      limb.external = 0;
      limb.bleedCycles = 0;
      limb.bandaged = true;
    }
    if (kind === 'BurnKit' || kind === 'Ointment') {
      limb.burn = Math.max(0, limb.burn - heal);
      limb.salved = true;
    }
    patient.message = `Finished treating the ${limb.zone.toLowerCase()}.`;
  }
}

export function advanceMedicalSimulation(patient, rules, ticks) {
  for (let i = 0; i < ticks; i += 1) {
    patient.tick += 1;
    if (patient.action?.due === patient.tick) finishAction(patient, rules);
    if (patient.tick % cycleTicks !== 0 || patient.dead) continue;
    if (patient.absorbAt !== null && patient.tick >= patient.absorbAt) {
      for (const [id, amount] of Object.entries(patient.stomach)) add(patient.contents, id, amount);
      patient.stomach = {};
      patient.absorbAt = null;
    }
    runHealthCycle(patient, rules);
    if (!patient.dead) {
      mendFractures(patient, rules.reagents);
      metabolize(patient, rules);
    }
  }
}

export function medicalSimulationScan(patient, rules) {
  const { reagents } = rules;
  const health = effective(patient);
  const reviveTime = reviveSecondsRemaining(patient);
  let advice = patient.limbs.some((limb) => limb.internal) ? 'Internal bleeding detected.' : 'No additional advice.';
  if (patient.dead) advice = revivalBlock(patient) || `Defibrillation required. Revive window ${formatSimulationTime(reviveTime)}.`;
  return {
    patientStatus: patient.dead ? 'Deceased' : unconscious(patient)
      ? 'Unconscious' : health <= -5000 ? 'Critical' : '',
    health: [tenths(health)], brute: [tenths(total(patient, 'brute'))], burn: [tenths(total(patient, 'burn'))],
    toxin: [tenths(patient.toxin)], oxygen: [tenths(patient.oxygen)],
    vitals: { bloodPercent: Math.round(100 * patient.blood / normalBlood), bloodVolume: tenths(patient.blood),
      bloodType: 'O+', pulse: patient.dead ? 0 : 72 },
    limbFindings: patient.limbs.filter((limb) => limb.brute || limb.burn || limb.external || limb.internal || limb.broken)
      .map((limb) => ({
        zone: limb.zone, brute: Math.round(100 * limb.brute / limb.cap), burn: Math.round(100 * limb.burn / limb.cap),
        flags: [limb.broken && 'Broken', limb.splinted && 'Splinted', limb.external && 'Bleeding', limb.internal && 'IB',
          limb.bandaged && 'Bandaged', limb.salved && 'Salved'].filter(Boolean),
        fracture: !patient.dead && limb.broken ? fractureEstimate(limb, reagents[osteracilId], patient.contents[osteracilId]) : null,
      })),
    reagents: Object.entries(patient.contents).map(([id, amount]) => ({
      name: reagents[id].name, units: amount / 100, color: reagents[id].color, overdose: overdoseLevel(reagents[id], amount),
    })),
    organFindings: Object.entries(patient.organs).filter(([, damage]) => damage > 0)
      .map(([name, damage]) => ({ name, damage, status: damage >= 30 ? 'Broken' : damage >= 10 ? 'Bruised' : '' })),
    medicalAdvice: [advice],
    surgeryFindings: Object.keys(patient.surgery).map((zone) => surgeryFinding(patient, rules, zone)),
    task: 'Read the live HF2 as you treat. Check the medicine log for absorption and the amount each drug healed.',
  };
}

function fractureEstimate(limb, reagent, active = 0) {
  if (!reagent) return null;
  const progress = fractureProgressPerCycle(limb.splinted, reagent.properties.Bonemending);
  if (!progress) return null;
  const cycles = Math.ceil((limb.mendTarget - limb.mendProgress) / progress);
  const needed = cycles * reagent.metabolism;
  return { seconds: cycles * cycleTicks / ticksPerSecond, additional: Math.max(0, needed - active) / 100 };
}

export function medicineTimeline(patient, rules) {
  const ids = new Set([...Object.keys(patient.ledger), ...Object.keys(patient.contents)]);
  const describeHealed = (tracks) => Object.entries(tracks || {}).filter(([, amount]) => amount > 0)
    .map(([track, amount]) => `${(amount / 100).toFixed(2)} ${track}`).join(', ');
  return [...ids].map((id) => {
    const entry = patient.ledger[id];
    const reagent = rules.reagents[id];
    const pending = patient.stomach[id] || 0;
    const blood = patient.contents[id] || 0;
    return {
      name: reagent.name, given: (entry?.given || 0) / 100, pending: pending / 100, blood: blood / 100,
      rate: reagent.metabolism / 100, cycleSeconds: cycleTicks / ticksPerSecond,
      spent: (entry?.spent || 0) / 100, lastSpent: (entry?.lastSpent || 0) / 100,
      absorption: pending && patient.absorbAt !== null
        ? gameSeconds(Math.ceil(patient.absorbAt / cycleTicks) * cycleTicks - patient.tick) : null,
      clearsIn: blood && reagent.metabolism ? (Math.ceil(blood / reagent.metabolism) - 1) * 2
        + gameSeconds(cycleTicks - (patient.tick % cycleTicks)) : null,
      healed: describeHealed(entry?.healed), lastHealed: describeHealed(entry?.lastHealed),
    };
  });
}

export function formatSimulationTime(seconds) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
