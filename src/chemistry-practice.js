import { medicineEffects, reactions, reagentColors } from './chemistry-medicines.js';

export const dispenseAmounts = [5, 10, 15, 20, 30, 40, 60];
export const reagents = reagentColors;
export const atmReagents = ['Coagulation Factor', 'Ossein Extract'];
export const stockedMedicines = ['Bicaridine', 'Dylovene', 'Dexalin', 'Inaprovaline', 'Kelotane', 'Oxycodone', 'Peridaxon', 'Tramadol'];
export const dispenserReagents = ['Aluminum', 'Carbon', 'Carbon Dioxide', 'Chlorine', 'Copper', 'Ethanol', 'Fluorine',
  'Hydrogen', 'Iodine', 'Iron', 'Lithium', 'Mercury', 'Nitrogen', 'Oxygen', 'Phosphorus', 'Potassium', 'Radium',
  'Silicon', 'Sodium', 'Sugar', 'Sulfur', 'Acid', 'Water'];
export const practiceReagents = ['Phoron', 'Carpotoxin'];
export const exercises = Object.entries({ ...medicineEffects,
  Cryptobiolin: 'An intermediate for Rezadone and Spaceacillin.',
  'Mindbreaker Toxin': 'An intermediate for several psychiatric medicine recipes.',
}).sort(([left], [right]) => left.localeCompare(right)).map(([name, effect]) => ({ name, effect }));
export const recipeFor = (name) => reactions[name];
export const startingExercise = exercises.find(({ name }) => name === 'Inaprovaline');

export function medicineSource(name) {
  if (atmReagents.includes(name)) return 'ATM bottle';
  if (dispenserReagents.includes(name)) return 'Chemical Dispenser';
  if (practiceReagents.includes(name)) return 'Practice stock';
  if (stockedMedicines.includes(name)) return 'Wey-Chem Plus or mix it';
  if (recipeFor(name)) return 'Mix it first';
  if (name === 'Russian Red') return 'Found in prefilled pill bottles';
  return 'No bench recipe in the game definitions';
}

export const volume = (mixture) => Object.values(mixture).reduce((total, amount) => total + amount, 0);
export const units = (amount) => `${(amount / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })} U`;

export function combine(target, source) {
  for (const [name, amount] of Object.entries(source)) target[name] = (target[name] || 0) + amount;
}

export function react(mixture) {
  const created = {};
  let changed;
  do {
    changed = false;
    for (const [result, { amount, ingredients, catalysts }] of Object.entries(reactions)) {
      const available = (name) => mixture[name] || 0;
      if (Object.entries(catalysts || {}).some(([name, needed]) => available(name) < needed)) continue;
      const entries = Object.entries(ingredients);
      const batches = Math.min(...entries.map(([name, needed]) =>
        Math.floor((available(name) - Math.max(needed, catalysts?.[name] || 0)) / needed) + 1));
      if (batches <= 0) continue;
      for (const [name, needed] of entries) {
        mixture[name] -= needed * batches;
        if (!mixture[name]) delete mixture[name];
      }
      const produced = amount * batches;
      combine(mixture, { [result]: produced });
      combine(created, { [result]: produced });
      changed = true;
    }
  } while (changed);
  return created;
}

export function withdraw(mixture, amount) {
  const taken = {};
  let remaining = volume(mixture);
  for (const [name, available] of Object.entries(mixture)) {
    const share = Math.round(amount * available / remaining);
    if (share) taken[name] = share;
    mixture[name] -= share;
    if (!mixture[name]) delete mixture[name];
    remaining -= available;
    amount -= share;
  }
  return taken;
}
