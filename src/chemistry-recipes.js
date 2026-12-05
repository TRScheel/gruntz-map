import { atmReagents, combine, dispenserReagents, exercises, practiceReagents, react, units, volume, withdraw } from './chemistry-practice.js';
import { downloadDocumentJson, makeDocumentLink, readDocumentLink } from './shared-document.js';

const link = { path: '/chemistry/recipes', key: 'recipe', label: 'recipe' };
const storageKey = 'gruntzmapper-chemistry-recipes-v1';
export const maxRecipeSteps = 60;
export const maxStepIngredients = 12;
export const reagentOptions = [...new Set([...dispenserReagents, ...atmReagents, ...practiceReagents, ...exercises.map(({ name }) => name)])].sort();
const knownReagents = new Set(reagentOptions);
export const recipeActions = {
  mix: 'Mix reagents', remove: 'Remove reagents', transfer: 'Transfer mixture',
  pills: 'Make pills', bottles: 'Fill bottles', note: 'Instruction',
};

export const recipeVesselName = (vessel) => vessel === 'batch' ? 'Batch' : 'Reserve';
export const describeMixture = (composition) => Object.entries(composition).map(([name, amount]) => `${units(amount)} ${name}`).join(' · ') || 'Empty';

const text = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const validAmount = (amount) => Number.isFinite(amount) && amount >= 0.01 && amount <= 10000;
const centi = (amount) => Math.round(amount * 100);
const validCount = (count) => Number.isInteger(count) && count >= 1 && count <= 160;

export function validateRecipe(document) {
  if (document?.kind !== 'gruntzmapper-chemistry-recipe' || document.version !== 1 || !Array.isArray(document.steps)
    || !document.steps.length || document.steps.length > maxRecipeSteps) throw new Error('This is not a supported chemistry recipe.');
  return {
    kind: document.kind, version: 1, name: text(document.name, 120) || 'Chemistry recipe',
    steps: document.steps.map((step) => {
      if (!step || !Object.hasOwn(recipeActions, step.action)) throw new Error('This recipe has an unsupported step.');
      const { action, reagents, count, amount } = step;
      const common = { action, vessel: step.vessel === 'reserve' ? 'reserve' : 'batch', note: text(step.note, 500) };
      if (action === 'mix' || action === 'remove') {
        if (!Array.isArray(reagents) || reagents.length > maxStepIngredients || !reagents.length
          || reagents.some((entry) => !entry || !knownReagents.has(entry.name) || !validAmount(entry.amount))) {
          throw new Error('Each mix or removal step needs a valid reagent and quantity.');
        }
        return { ...common, reagents: reagents.map(({ name, amount }) => ({ name, amount: centi(amount) / 100 })) };
      }
      if (action === 'pills' || action === 'bottles') {
        if (!validCount(count) || (amount !== '' && amount != null && (!validAmount(amount) || amount > 60))) {
          throw new Error('Each packaging step needs a valid count and at most 60 U per container.');
        }
        return { ...common, count, amount: amount ? centi(amount) / 100 : '' };
      }
      if (action === 'note' && !common.note) throw new Error('Add text to each instruction step.');
      return common;
    }),
  };
}

export function summarizeRecipe(steps) {
  const vessels = { batch: {}, reserve: {} };
  return steps.map((step) => {
    const current = vessels[step.vessel];
    const other = step.vessel === 'batch' ? vessels.reserve : vessels.batch;
    const output = { issue: '', packed: null, dose: 0 };
    if (step.action === 'mix' || step.action === 'remove') {
      const change = {};
      for (const { name, amount } of step.reagents) {
        if (knownReagents.has(name) && validAmount(amount)) combine(change, { [name]: centi(amount) });
      }
      if (step.action === 'mix') {
        combine(current, change);
        react(current);
      } else {
        const missing = Object.entries(change).find(([name, amount]) => (current[name] || 0) < amount);
        if (missing) output.issue = `There isn’t enough ${missing[0]} in this mixture.`;
        else for (const [name, amount] of Object.entries(change)) {
          current[name] -= amount;
          if (!current[name]) delete current[name];
        }
      }
    } else if (step.action === 'transfer') {
      if (!volume(current)) output.issue = 'This mixture is empty.';
      else {
        combine(other, withdraw(current, volume(current)));
        react(other);
      }
    } else if (step.action === 'pills' || step.action === 'bottles') {
      const available = volume(current);
      const dose = step.amount === '' || step.amount == null ? Math.min(6000, Math.floor(available / step.count)) : centi(step.amount);
      if (!validCount(step.count) || !(dose > 0 && dose <= 6000)) output.issue = 'Choose a count and a dose within the container limit.';
      else if (dose * step.count > available) output.issue = 'There isn’t enough mixture to fill that many containers.';
      else {
        output.dose = dose;
        output.packed = withdraw(current, dose * step.count);
      }
    }
    return { ...output, batch: { ...vessels.batch }, reserve: { ...vessels.reserve } };
  });
}

export const makeRecipeLink = (document) => makeDocumentLink(validateRecipe(document), link);
export async function readRecipeLink(url) {
  if (!new URL(url).hash.startsWith('#recipe=')) return null;
  return validateRecipe(await readDocumentLink(url, link));
}

export const downloadRecipeJson = (document, name) => downloadDocumentJson(document, name, 'chemistry-recipe');

export function readRecipeFolders() {
  try {
    const folders = JSON.parse(localStorage.getItem(storageKey));
    return Array.isArray(folders) ? folders.filter((folder) => folder?.id && folder.name && Array.isArray(folder.loadouts)) : [];
  } catch {
    return [];
  }
}

export const writeRecipeFolders = (folders) => localStorage.setItem(storageKey, JSON.stringify(folders));
