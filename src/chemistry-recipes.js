import { atmReagents, blendTemperature, combine, dispenserReagents, exercises, grinderSamples, practiceReagents, react, roomTemperature, units,
  reactDuringTemperatureChange, validTemperature, volume, withdraw } from './chemistry-practice.js';
import { reactions } from './chemistry-medicines.js';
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

const availableWithoutSynthesis = new Set([...dispenserReagents, ...atmReagents, ...practiceReagents]);
export const reverseRecipeProducts = Object.keys(reactions).sort((a, b) => a.localeCompare(b));

/** Build the deterministic reaction route for a requested amount of product. */
export function planReverseRecipe(product, requestedUnits) {
  if (!Object.hasOwn(reactions, product) || !Number.isFinite(requestedUnits) || requestedUnits <= 0) return null;
  const requested = Math.round(requestedUnits * 100);
  if (!requested) return null;

  const route = [];
  const startingMaterials = {};
  const catalysts = {};
  const produced = {};
  const consumed = {};
  const visiting = new Set();

  function addRequirement(name, amount) {
    if (availableWithoutSynthesis.has(name) || !Object.hasOwn(reactions, name)) {
      startingMaterials[name] = (startingMaterials[name] || 0) + amount;
      return;
    }
    expand(name, amount);
  }

  function expand(name, amount) {
    const reaction = reactions[name];
    if (!reaction || visiting.has(name)) {
      startingMaterials[name] = (startingMaterials[name] || 0) + amount;
      return;
    }
    const batches = Math.ceil(amount / reaction.amount);
    const output = reaction.amount * batches;
    visiting.add(name);
    for (const [ingredient, perBatch] of Object.entries(reaction.ingredients)) {
      const total = perBatch * batches;
      consumed[ingredient] = (consumed[ingredient] || 0) + total;
      addRequirement(ingredient, total);
    }
    for (const [catalyst, needed] of Object.entries(reaction.catalysts || {})) {
      catalysts[catalyst] = Math.max(catalysts[catalyst] || 0, needed);
      if (!availableWithoutSynthesis.has(catalyst) && !Object.hasOwn(reactions, catalyst)) {
        startingMaterials[catalyst] = Math.max(startingMaterials[catalyst] || 0, needed);
      }
    }
    visiting.delete(name);
    produced[name] = (produced[name] || 0) + output;
    route.push({ name, batches, output, minTemperature: reaction.minTemperature, maxTemperature: reaction.maxTemperature });
  }

  expand(product, requested);
  const leftovers = Object.fromEntries(Object.entries(produced)
    .map(([name, amount]) => [name, amount - (consumed[name] || 0)])
    .filter(([, amount]) => amount > 0));

  return {
    product,
    requested,
    output: produced[product] || 0,
    route,
    startingMaterials,
    catalysts,
    leftovers,
    minTemperature: Math.max(0, ...route.map(({ minTemperature }) => minTemperature || 0)),
  };
}

export function pendingReactions(result, vessel) {
  const mixture = result?.[vessel] || {};
  const temperature = result?.temperatures?.[vessel] ?? 20;
  return Object.entries(reactions).flatMap(([name, reaction]) => {
    const hasIngredients = Object.entries(reaction.ingredients).every(([ingredient, amount]) => (mixture[ingredient] || 0) >= amount);
    const hasCatalysts = Object.entries(reaction.catalysts || {}).every(([catalyst, amount]) => (mixture[catalyst] || 0) >= amount);
    if (!hasIngredients || !hasCatalysts) return [];
    if (temperature < (reaction.minTemperature ?? -Infinity)) return [{ name, direction: 'at least', temperature: reaction.minTemperature }];
    if (temperature > (reaction.maxTemperature ?? Infinity)) return [{ name, direction: 'at most', temperature: reaction.maxTemperature }];
    return [];
  });
}

export const recipeVesselName = (vessel) => vessel === 'batch' ? 'Batch' : 'Reserve';
export const describeMixture = (composition) => Object.entries(composition).map(([name, amount]) => `${units(amount)} ${name}`).join(' · ') || 'Empty';
export const describeRecipeVessel = (result, vessel) => volume(result[vessel])
  ? `${result.temperatures[vessel]} °C · ${describeMixture(result[vessel])}` : 'Empty';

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
  function addMixture(vessel, incoming, temperature = roomTemperature) {
    const current = vessels[vessel];
    const added = volume(incoming);
    if (!added) return;
    temperatures[vessel] = blendTemperature(volume(current), temperatures[vessel], added, temperature);
    combine(current, incoming);
    react(current, temperatures[vessel]);
  }
  return steps.map((step) => {
    const current = vessels[step.vessel];
    const otherVessel = step.vessel === 'batch' ? 'reserve' : 'batch';
    const output = { issue: '', packed: null, dose: 0 };
    if (step.action === 'mix') {
      for (const { name, amount } of step.reagents) {
        if (knownReagents.has(name) && validAmount(amount)) addMixture(step.vessel, { [name]: centi(amount) });
      }
    } else if (step.action === 'remove') {
      const change = {};
      for (const { name, amount } of step.reagents) {
        if (knownReagents.has(name) && validAmount(amount)) combine(change, { [name]: centi(amount) });
      }
      const missing = Object.entries(change).find(([name, amount]) => (current[name] || 0) < amount);
      if (missing) output.issue = `There isn’t enough ${missing[0]} in this mixture.`;
      else for (const [name, amount] of Object.entries(change)) {
        current[name] -= amount;
        if (!current[name]) delete current[name];
      }
    } else if (step.action === 'thermal') {
      if (!validTemperature(step.temperature)) output.issue = 'Set a target from 0 to 500 °C.';
      else if (!volume(current)) output.issue = 'This mixture is empty.';
      else {
        reactDuringTemperatureChange(current, temperatures[step.vessel], step.temperature);
        temperatures[step.vessel] = step.temperature;
      }
    } else if (step.action === 'grind') {
      if (!validGrind(step)) output.issue = 'Choose a grinder sample and a count from 1 to 16.';
      else {
        const incoming = Object.fromEntries(Object.entries(grinderSamples[step.sample].yields).map(([name, amount]) => [name, amount * step.count]));
        addMixture(step.vessel, incoming);
      }
    } else if (step.action === 'transfer') {
      if (!volume(current)) output.issue = 'This mixture is empty.';
      else {
        addMixture(otherVessel, withdraw(current, volume(current)), temperatures[step.vessel]);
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
    if (!volume(current)) temperatures[step.vessel] = roomTemperature;
    return { ...output, temperatures: { ...temperatures }, batch: { ...vessels.batch }, reserve: { ...vessels.reserve } };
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
