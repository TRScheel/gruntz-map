import { atmReagents, combine, dispenserReagents, exercises, grinderSamples, practiceReagents, react, roomTemperature, units,
  validTemperature, volume, withdraw } from './chemistry-practice.js';
import { downloadDocumentJson, makeDocumentLink, readDocumentLink } from './shared-document.js';

const link = { path: '/chemistry/recipes', key: 'recipe', label: 'recipe' };
const storageKey = 'gruntzmapper-chemistry-recipes-v1';
export const maxRecipeSteps = 60;
export const maxStepIngredients = 12;
const grinderReagents = Object.values(grinderSamples).flatMap(({ yields }) => Object.keys(yields));
export const reagentOptions = [...new Set([...dispenserReagents, ...atmReagents, ...practiceReagents, ...grinderReagents,
  ...exercises.map(({ name }) => name)])].sort();
const knownReagents = new Set(reagentOptions);
export const recipeActions = {
  mix: 'Mix reagents', remove: 'Remove reagents', transfer: 'Transfer mixture',
  thermal: 'Heat or chill', grind: 'Grind or juice',
  pills: 'Make pills', bottles: 'Fill bottles', note: 'Instruction',
};

export const recipeVesselName = (vessel) => vessel === 'batch' ? 'Batch' : 'Reserve';
export const describeMixture = (composition) => Object.entries(composition).map(([name, amount]) => `${units(amount)} ${name}`).join(' · ') || 'Empty';

const text = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const validAmount = (amount) => Number.isFinite(amount) && amount >= 0.01 && amount <= 10000;
const centi = (amount) => Math.round(amount * 100);
const validCount = (count) => Number.isInteger(count) && count >= 1 && count <= 160;
const validGrind = ({ sample, count }) => Object.hasOwn(grinderSamples, sample) && Number.isInteger(count) && count >= 1 && count <= 16;

export function validateRecipe(document) {
  if (document?.kind !== 'gruntzmapper-chemistry-recipe' || document.version !== 1 || !Array.isArray(document.steps)
    || !document.steps.length || document.steps.length > maxRecipeSteps) throw new Error('This is not a supported chemistry recipe.');
  return {
    kind: document.kind, version: 1, name: text(document.name, 120) || 'Chemistry recipe',
    steps: document.steps.map((step) => {
      if (!step || !Object.hasOwn(recipeActions, step.action)) throw new Error('This recipe has an unsupported step.');
      const { action, reagents, count, amount, temperature, sample } = step;
      const common = { action, vessel: step.vessel === 'reserve' ? 'reserve' : 'batch', note: text(step.note, 500) };
      if (action === 'mix' || action === 'remove') {
        if (!Array.isArray(reagents) || reagents.length > maxStepIngredients || !reagents.length
          || reagents.some((entry) => !entry || !knownReagents.has(entry.name) || !validAmount(entry.amount))) {
          throw new Error('Each mix or removal step needs a valid reagent and quantity.');
        }
        return { ...common, reagents: reagents.map(({ name, amount }) => ({ name, amount: centi(amount) / 100 })) };
      }
      if (action === 'thermal') {
        if (!validTemperature(temperature)) throw new Error('Set a target from 0 to 500 °C.');
        return { ...common, temperature };
      }
      if (action === 'grind') {
        if (!validGrind(step)) throw new Error('Choose a grinder sample and a count from 1 to 16.');
        return { ...common, sample, count };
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
  const temperatures = { batch: roomTemperature, reserve: roomTemperature };
  return steps.map((step) => {
    const current = vessels[step.vessel];
    const otherVessel = step.vessel === 'batch' ? 'reserve' : 'batch';
    const other = vessels[otherVessel];
    const output = { issue: '', packed: null, dose: 0 };
    if (step.action === 'mix' || step.action === 'remove') {
      const change = {};
      for (const { name, amount } of step.reagents) {
        if (knownReagents.has(name) && validAmount(amount)) combine(change, { [name]: centi(amount) });
      }
      if (step.action === 'mix') {
        combine(current, change);
        react(current, temperatures[step.vessel]);
      } else {
        const missing = Object.entries(change).find(([name, amount]) => (current[name] || 0) < amount);
        if (missing) output.issue = `There isn’t enough ${missing[0]} in this mixture.`;
        else for (const [name, amount] of Object.entries(change)) {
          current[name] -= amount;
          if (!current[name]) delete current[name];
        }
      }
    } else if (step.action === 'thermal') {
      if (!validTemperature(step.temperature)) output.issue = 'Set a target from 0 to 500 °C.';
      else if (!volume(current)) output.issue = 'This mixture is empty.';
      else {
        temperatures[step.vessel] = step.temperature;
        react(current, step.temperature);
      }
    } else if (step.action === 'grind') {
      if (!validGrind(step)) output.issue = 'Choose a grinder sample and a count from 1 to 16.';
      else {
        for (const [name, amount] of Object.entries(grinderSamples[step.sample].yields)) combine(current, { [name]: amount * step.count });
        react(current, temperatures[step.vessel]);
      }
    } else if (step.action === 'transfer') {
      if (!volume(current)) output.issue = 'This mixture is empty.';
      else {
        const incoming = volume(current);
        const existing = volume(other);
        temperatures[otherVessel] = (temperatures[otherVessel] * existing + temperatures[step.vessel] * incoming) / (existing + incoming);
        combine(other, withdraw(current, incoming));
        temperatures[step.vessel] = roomTemperature;
        react(other, temperatures[otherVessel]);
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
