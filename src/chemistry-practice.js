// A small teaching subset of the installed game's reagent and reaction definitions.
export const dispenseAmounts = [5, 10, 15, 20, 30, 40, 60];
export const reagents = {
  Carbon: '#a2aaba', Oxygen: '#8dd2fc', Sugar: '#f3dda0', Water: '#82bffa',
  Iron: '#d5a28d', Sodium: '#b9b7ee', Inaprovaline: '#e5aadd', Bicaridine: '#ff998b',
};
export const dispenserReagents = ['Carbon', 'Oxygen', 'Sugar', 'Water', 'Iron', 'Sodium'];
export const exercises = [
  { name: 'Inaprovaline', mix: 'Dispense 10 U each of Carbon, Oxygen, and Sugar to make 30 U of Inaprovaline.' },
  { name: 'Bicaridine', mix: 'Dispense 5 U each of Carbon, Oxygen, and Sugar. Once they form Inaprovaline, add 15 U of Carbon.' },
];
const reactions = [
  { result: 'Inaprovaline', amount: 3, ingredients: { Carbon: 1, Oxygen: 1, Sugar: 1 } },
  { result: 'Bicaridine', amount: 2, ingredients: { Inaprovaline: 1, Carbon: 1 } },
];

export const volume = (mixture) => Object.values(mixture).reduce((total, amount) => total + amount, 0);
export const units = (amount) => `${(amount / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })} U`;

export function combine(target, source) {
  for (const [name, amount] of Object.entries(source)) target[name] = (target[name] || 0) + amount;
}

export function react(mixture) {
  const created = {};
  for (const { result, amount, ingredients } of reactions) {
    const entries = Object.entries(ingredients);
    const batches = Math.min(...entries.map(([name, needed]) => Math.floor((mixture[name] || 0) / needed / 100)));
    if (!batches) continue;
    for (const [name, needed] of entries) {
      mixture[name] -= needed * batches * 100;
      if (!mixture[name]) delete mixture[name];
    }
    const produced = amount * batches * 100;
    combine(mixture, { [result]: produced });
    created[result] = produced;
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
