import { advanceMedicalSimulation, applyTrainingCpr, cprBlock, createMedicalSimulation, isConscious, revivalBlock,
  ticksPerSecond } from './medical-simulation.js';

export const trialDifficulties = { easy: 1, medium: 2, hard: 3, impossible: 4 };
export const trialDuration = 600 * ticksPerSecond;
const arrivalInterval = 120 * ticksPerSecond;
const names = ['Vega North', 'Ellis Ward', 'Mara Venn', 'Remy Quill', 'Ari Stone', 'Casey Vale',
  'Riley Pike', 'Morgan Bell', 'Sam Reed', 'Jules Lane', 'Kit Rowan', 'Robin Shaw'];

function seededRandom(seed) {
  let state = 2166136261;
  for (const character of seed) state = Math.imul(state ^ character.codePointAt(0), 16777619);
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(items, random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function makeCase(name, difficulty, deadline, random) {
  const wound = (base) => base + 10 * Math.floor(random() * 80);
  if (deadline !== null) {
    return {
      name, dead: true, blood: 54200, toxin: 0, oxygen: 4200, reviveTicks: deadline,
      limbs: { chest: [wound(6500), 0, 100], head: [wound(2600)], 'left-leg': [wound(2700), 0, 110] },
    };
  }
  const severity = trialDifficulties[difficulty];
  return {
    name, dead: false, blood: 55200 - severity * 900, toxin: severity * 150, oxygen: 500 + severity * 200,
    limbs: { chest: [wound(1700 + severity * 200)], 'left-arm': [wound(900), severity * 300, 150],
      'right-leg': [wound(1000), 0, 120, severity >= 3 ? 530 : 0, severity >= 2] },
  };
}

export function createTriageTrial(difficulty, seed, rules) {
  const random = seededRandom(`triage-v1:${difficulty}:${seed}`);
  const shuffledNames = shuffle(names, random);
  const initialCount = trialDifficulties[difficulty];
  const shock = rules.defib.ticks;
  const grace = Math.round(ticksPerSecond * 0.75);
  // Two Impossible casualties expire before a single player can complete two interventions.
  // The first shock's knockout also keeps a player from recruiting a helper by then.
  const opening = {
    easy: [95 * ticksPerSecond],
    medium: [null, 45 * ticksPerSecond],
    hard: [shock + grace, 2 * shock + grace, 3 * shock + grace],
    impossible: [shock + grace, shock + grace, 2 * shock + grace, 3 * shock + grace],
  };
  const deadlines = shuffle(opening[difficulty], random);
  const roster = Array.from({ length: initialCount + 4 }, (_, index) => {
    const initial = index < initialCount;
    const arrival = initial ? 0 : (index - initialCount + 1) * arrivalInterval;
    const laterDeadline = random() < 0.65 ? (100 - initialCount * 10 + Math.floor(random() * 40)) * ticksPerSecond : null;
    const fixture = makeCase(shuffledNames[index], difficulty, initial ? deadlines[index] : laterDeadline, random);
    const patient = createMedicalSimulation(fixture, rules, seededRandom(`triage-v1:${difficulty}:${seed}:${index}`));
    return { id: index + 1, arrival, patient, neededRevival: fixture.dead, sentAt: null, assignment: null };
  });
  return { difficulty, seed, tick: 0, roster };
}

export const currentTrialPatients = (trial) => trial.roster.filter(({ arrival }) => arrival <= trial.tick);
export const activeTrialTreatment = (trial) => currentTrialPatients(trial).find(({ patient }) => patient.action)?.patient;

export function assignTrialCpr(trial, target, preferred) {
  if (target.sentAt !== null || isConscious(target.patient) || (target.patient.dead && revivalBlock(target.patient))) {
    return { message: `${target.patient.name} cannot receive CPR right now.` };
  }
  const available = currentTrialPatients(trial).filter((entry) => entry.id !== target.id && entry.sentAt === null
    && !entry.assignment && !entry.patient.action && isConscious(entry.patient));
  const helper = available.find(({ id }) => id === preferred?.id) || available[0];
  if (!helper) return { message: 'No conscious patient is available to do CPR.' };
  if (trial.roster.some(({ assignment }) => assignment?.targetId === target.id)) {
    return { message: `${target.patient.name} already has a CPR helper.` };
  }
  helper.assignment = { targetId: target.id, due: null };
  return { message: `${helper.patient.name} will perform CPR on ${target.patient.name}.` };
}

export function sendTrialPatient(trial, entry) {
  if (entry.sentAt !== null) return { message: `${entry.patient.name} is already on the frontline.` };
  if (!isConscious(entry.patient) || entry.patient.action) {
    return { message: 'Choose a conscious patient who is free to leave.' };
  }
  entry.sentAt = trial.tick;
  entry.assignment = null;
  return { message: `${entry.patient.name} returned to the frontline.` };
}

function advanceHelpers(trial, rules) {
  for (const helper of currentTrialPatients(trial)) {
    if (!helper.assignment) continue;
    const target = trial.roster.find(({ id }) => id === helper.assignment.targetId);
    if (!isConscious(helper.patient) || helper.patient.action || target.sentAt !== null || isConscious(target.patient)
      || (target.patient.dead && revivalBlock(target.patient))) {
      helper.assignment = null;
      continue;
    }
    const { due } = helper.assignment;
    if (due !== null && trial.tick >= due) {
      if (!cprBlock(target.patient)) target.patient.message = applyTrainingCpr(target.patient, rules.tuning);
      helper.assignment.due = null;
    }
    if (helper.assignment.due === null && !cprBlock(target.patient)) {
      helper.assignment.due = trial.tick + rules.tuning.CprDoAfterTicks;
    }
  }
}

export function advanceTriageTrial(trial, rules, ticks) {
  const end = Math.min(trialDuration, trial.tick + ticks);
  while (trial.tick < end) {
    trial.tick += 1;
    for (const entry of currentTrialPatients(trial)) {
      if (entry.sentAt !== null || entry.arrival === trial.tick) continue;
      advanceMedicalSimulation(entry.patient, rules, 1);
      if (entry.patient.dead) entry.neededRevival = true;
    }
    advanceHelpers(trial, rules);
  }
}

export function trialScore(trial) {
  const patients = currentTrialPatients(trial);
  return {
    saved: patients.filter(({ neededRevival, patient }) => neededRevival && !patient.dead).length,
    lost: patients.filter(({ patient }) => patient.dead
      && (patient.tick >= patient.reviveUntil || trial.tick >= trialDuration)).length,
    guns: patients.filter(({ sentAt }) => sentAt !== null).length,
    gunTicks: patients.reduce((total, { sentAt }) => sentAt === null ? total : total + trial.tick - sentAt, 0),
  };
}
