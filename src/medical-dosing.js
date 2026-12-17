export const medicineCycleSeconds = 2;

export const fractureTargets = {
  chest: 360, head: 300, groin: 360,
  'left-arm': 180, 'right-arm': 180, 'left-hand': 90, 'right-hand': 90,
  'left-leg': 180, 'right-leg': 180, 'left-foot': 90, 'right-foot': 90,
};
export const splintedFractureProgress = 25;
export const fractureProgressPerCycle = (splinted, potency) =>
  Math.floor(Math.max(0, potency - (splinted ? 0 : 100)) / 10);

export function overdoseLevel(reagent, amount) {
  if (reagent.cannotOverdose || !reagent.overdose || amount <= reagent.overdose) return '';
  return reagent.critical && amount > reagent.critical ? 'Critical overdose' : 'Overdose';
}

export function medicineHealing(properties) {
  const half = (property) => Math.floor((properties[property] || 0) / 2);
  const tissue = (potency) => potency > 200 ? potency + Math.floor(potency / 2) : potency;
  return {
    brute: tissue(half('Neogenetic')),
    burn: tissue(half('Anticorrosive')),
    toxin: 2 * half('Antitoxic'),
    oxygen: half('Oxygenating') >= 300 ? Infinity : half('Oxygenating'),
    brain: 100 * Math.floor(3 * half('Neuropeutic') / 100),
    eyes: half('Oculopeutic') > 0 ? 100 * Math.max(1, Math.floor(half('Oculopeutic') / 100)) : 0,
  };
}

export function planDose(reagent, current, pending, proposed, target, effect) {
  const { metabolism, properties } = reagent;
  const available = current + pending;
  const amount = available + proposed;
  const cycles = amount > 0 ? Math.floor(Math.max(0, amount - 10) / metabolism) + 1 : 0;
  const neededCycles = target > 0 && effect > 0 ? Math.max(1, Math.ceil(target / effect)) : 0;
  const cycleBudget = neededCycles * metabolism;
  const minimum = neededCycles ? (neededCycles - 1) * metabolism + 10 : 0;
  return {
    amount, cycles, seconds: cycles * medicineCycleSeconds, neededCycles,
    additional: Math.max(0, cycleBudget - available),
    minimumAdditional: Math.max(0, minimum - available),
    healing: cycles > 0 ? cycles * effect : 0,
    overdose: overdoseLevel(reagent, amount),
    headroom: reagent.overdose && !reagent.cannotOverdose ? Math.max(0, reagent.overdose - available) : null,
    knockout: properties.Sedative > 0 && amount >= properties.Sedative,
  };
}
