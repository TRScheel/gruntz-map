import { doseReferences, medicineEffects, reactions, reagentColors } from './chemistry-medicines.js';

export const dispenseAmounts = [5, 10, 15, 20, 30, 40, 60];
export const reagents = reagentColors;
export const atmReagents = ['Coagulation Factor', 'Ossein Extract'];
export const stockedMedicines = ['Bicaridine', 'Dylovene', 'Dexalin', 'Inaprovaline', 'Kelotane', 'Oxycodone', 'Peridaxon', 'Tramadol'];
export const dispenserReagents = ['Aluminum', 'Carbon', 'Carbon Dioxide', 'Chlorine', 'Copper', 'Ethanol', 'Fluorine',
  'Hydrogen', 'Iodine', 'Iron', 'Lithium', 'Mercury', 'Nitrogen', 'Oxygen', 'Phosphorus', 'Potassium', 'Radium',
  'Silicon', 'Sodium', 'Sugar', 'Sulfur', 'Acid', 'Water'];
export const sodaDispenserReagents = ['Banana Juice', 'Berry Juice', 'Carrot juice', 'Chocolate Syrup', 'Coffee', 'Dr. Gibb',
  'Ice', 'Lemon Lime', 'Space Cola', 'Space-Up', 'Mountain Wind', 'Soda Water', 'Tonic Water', 'Grape Juice',
  'Lemon Juice', 'Lime Juice', 'Cream', 'Orange juice', 'Tea', 'Tomato Juice', 'Watermelon Juice', 'Sugar', 'Water'];
export const boozeDispenserReagents = ['Ice', 'Soda Water', 'Tonic Water', 'Ale', 'Beer', 'Cognac', 'Deadrum', 'Gin',
  'Kahlua', 'Mead', 'Sake', 'Tequila', 'Thirteen Loko', 'Vermouth', 'Vodka', 'Whiskey', 'Wine', 'Sugar', 'Water'];
export const practiceReagents = ['Phoron', 'Carpotoxin', 'Silver'];
export const roomTemperature = 20;
export const thermalLimits = { min: 0, max: 500 };
export const grinderSamples = {
  'Phoron sheet': { action: 'grind', yields: { Phoron: 2000 } },
  'Gold sheet': { action: 'grind', yields: { Gold: 2000 } },
  'Carp fillet': { action: 'grind', yields: { 'Fish Meat': 300, Carpotoxin: 600 } },
  'Chocolate bar': { action: 'grind', yields: { 'Chocolate Syrup': 200, Sugar: 200, 'Coco Powder': 200 } },
  Tomato: { action: 'juice', yields: { 'Tomato Juice': 1500 } },
  Carrot: { action: 'juice', yields: { 'Carrot Juice': 1500 } },
  Banana: { action: 'juice', yields: { 'Banana Juice': 500 } },
  Potato: { action: 'juice', yields: { 'Potato Juice': 2500 } },
  Lemon: { action: 'juice', yields: { 'Lemon Juice': 2200 } },
  Orange: { action: 'juice', yields: { 'Orange Juice': 2200 } },
  Lime: { action: 'juice', yields: { 'Lime Juice': 2200 } },
  Watermelon: { action: 'juice', yields: { 'Watermelon Juice': 1500 } },
};
export const validTemperature = (value) => Number.isInteger(value) && value >= thermalLimits.min && value <= thermalLimits.max;
export const exercises = Object.entries({ ...medicineEffects,
  Ammonia: 'An intermediate for Diethylamine.',
  Methane: 'An intermediate for Formaldehyde.',
  Diethylamine: 'A heated intermediate for Ketamine.',
  'Chlorine Trifluoride': 'An industrial reagent made in the thermal exchange unit.',
  Formaldehyde: 'An industrial reagent made in the thermal exchange unit.',
  'Firefighting Foam': 'An industrial reagent made by chilling a mixture.',
  Cryptobiolin: 'An intermediate for Rezadone.',
}).sort(([left], [right]) => left.localeCompare(right)).map(([name, effect]) => ({ name, effect }));
export const recipeFor = (name) => reactions[name];
export const doseFor = (name) => doseReferences[name];
export const startingExercise = exercises.find(({ name }) => name === 'Inaprovaline');

export function medicineSource(name) {
  if (atmReagents.includes(name)) return 'ATM bottle';
  if (dispenserReagents.includes(name)) return 'Chemical Dispenser';
  if (sodaDispenserReagents.includes(name)) return 'Soda fountain';
  if (boozeDispenserReagents.includes(name)) return 'Booze dispenser';
  if (name === 'Phoron') return 'Grind Phoron sheets in game';
  if (name === 'Carpotoxin') return 'Extract from carp fillets in game';
  if (name === 'Silver') return 'Practice stock';
  if (stockedMedicines.includes(name)) return 'Wey-Chem Plus or mix it';
  if (recipeFor(name)) return 'Mix it first';
  return '';
}

export const volume = (mixture) => Object.values(mixture).reduce((total, amount) => total + amount, 0);
export const units = (amount) => `${(amount / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })} U`;

export function blendTemperature(existing, currentTemp, incoming, incomingTemp = roomTemperature) {
  if (!incoming) return currentTemp;
  if (!existing) return incomingTemp;
  // The game weights liquid volume and truncates the result to tenths of a degree.
  return Math.floor((existing * Math.round(currentTemp * 10) + incoming * Math.round(incomingTemp * 10))
    / (existing + incoming)) / 10;
}

export function combine(target, source) {
  for (const [name, amount] of Object.entries(source)) target[name] = (target[name] || 0) + amount;
}

export function react(mixture, temperature = roomTemperature) {
  const created = {};
  let changed;
  do {
    changed = false;
    for (const [result, { amount, ingredients, catalysts, minTemperature, maxTemperature }] of Object.entries(reactions)) {
      if (temperature < (minTemperature ?? -Infinity) || temperature > (maxTemperature ?? Infinity)) continue;
      const available = (name) => mixture[name] || 0;
      if (Object.entries(catalysts || {}).some(([name, needed]) => available(name) < needed)) continue;
      const entries = Object.entries(ingredients);
      // Catalysts qualify the reaction before it fires. Required reagents determine batch size.
      const batches = Math.min(...entries.map(([name, needed]) => Math.floor(available(name) / needed)));
      if (batches <= 0) continue;
      for (const [name, needed] of entries) {
        mixture[name] -= needed * batches;
        if (!mixture[name]) delete mixture[name];
      }
      const produced = amount * batches;
      combine(mixture, { [result]: produced });
      combine(created, { [result]: produced });
      changed = true;
      break;
    }
  } while (changed);
  return created;
}

export function reactDuringTemperatureChange(mixture, from, to) {
  if (from === to) return {};
  const warming = to > from;
  // Only crossing into a reaction's permitted temperature range can enable it.
  const thresholds = Object.values(reactions)
    .map((reaction) => warming ? reaction.minTemperature : reaction.maxTemperature)
    .filter((point) => warming ? from < point && point < to : from > point && point > to);
  const created = {};
  for (const temperature of [...new Set(thresholds)].sort((a, b) => warming ? a - b : b - a).concat(to)) {
    combine(created, react(mixture, temperature));
  }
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
