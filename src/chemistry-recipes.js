import { atmReagents, blendTemperature, boozeDispenserReagents, combine, dispenserReagents, exercises, grinderSamples, react, roomTemperature, sodaDispenserReagents, stockedMedicines, units,
  reactDuringTemperatureChange, validTemperature, volume, withdraw } from './chemistry-practice.js';
import { reactions } from './chemistry-medicines.js';
import { downloadDocumentJson, makeDocumentLink, readDocumentLink } from './shared-document.js';

const link = { path: '/chemistry/recipes', key: 'recipe', label: 'recipe' };
const storageKey = 'gruntzmapper-chemistry-recipes-v1';
export const maxRecipeSteps = 60;
export const maxStepIngredients = 12;
const grinderReagents = Object.values(grinderSamples).flatMap(({ yields }) => Object.keys(yields));
export const reagentOptions = [...new Set([...dispenserReagents, ...sodaDispenserReagents, ...boozeDispenserReagents,
  ...atmReagents, ...grinderReagents,
  ...Object.keys(reactions),
  ...Object.values(reactions).flatMap(({ ingredients, catalysts = {} }) => [...Object.keys(ingredients), ...Object.keys(catalysts)]),
  ...exercises.map(({ name }) => name)])].sort();
const knownReagents = new Set(reagentOptions);
export const recipeActions = {
  mix: 'Mix reagents', remove: 'Remove reagents', transfer: 'Transfer mixture',
  thermal: 'Heat or chill', grind: 'Grind or juice', fill: 'Fill container',
  pills: 'Make pills', bottles: 'Fill bottles', pillBottles: 'Put pills in bottles', keep: 'Take container with you', note: 'Instruction',
};
export const recipeActionOptions = Object.entries(recipeActions).filter(([value]) => value !== 'pillBottles')
  .map(([value, label]) => ({ value, label }));

export const chemistryVessels = {
  beaker500: { label: '500 U beaker', capacity: 50000 },
  beaker120: { label: '120 U beaker', capacity: 12000 },
  beaker60: { label: '60 U beaker', capacity: 6000 },
  flask60: { label: '60 U flask', capacity: 6000 },
};
export const defaultRecipeVessels = {
  batch: { label: 'Container A', type: 'beaker120', source: 'sourced' },
};
export const materialSources = { sourced: 'Sourced in game', atm: 'ATM', qm: 'QM', chemDispenser: 'Chemical dispenser',
  sodaDispenser: 'Soda fountain', boozeDispenser: 'Booze dispenser' };
export const sourceContainers = ['60 U reagent bottle', 'Pressurized reagent canister', 'Chemical dispenser', 'Soda fountain', 'Booze dispenser'];

const availableWithoutSynthesis = new Set([...dispenserReagents, ...sodaDispenserReagents, ...boozeDispenserReagents,
  ...atmReagents, ...stockedMedicines]);
const reagentKey = (name) => name.toLocaleLowerCase();
let configuredDirectSources;
let configuredSourceable;
export function configureRecipeSourceability(entries) {
  configuredDirectSources = new Set(entries.filter(({ sourceable, synthesizable }) => sourceable && !synthesizable).map(({ name }) => reagentKey(name)));
  configuredSourceable = new Set(entries.filter(({ sourceable }) => sourceable).map(({ name }) => reagentKey(name)));
}
const directlyAvailable = (name) => configuredDirectSources
  ? configuredDirectSources.has(reagentKey(name)) : availableWithoutSynthesis.has(name);
const initialSourceable = new Set(reagentOptions.map(reagentKey));
const isSourceable = (name) => (configuredSourceable || initialSourceable).has(reagentKey(name));
export const reverseRecipeProducts = [...new Set([...Object.keys(reactions), ...availableWithoutSynthesis])].sort((a, b) => a.localeCompare(b));
export const canSourceReagentDirectly = (name) => directlyAvailable(name);
export const formulationContainers = {
  syringe: { label: 'Syringe', capacity: 1500, maxCount: 1 },
  autoinjector: { label: 'Autoinjector', capacity: 4500, maxCount: 1 },
  pill: { label: 'Pill', capacity: 6000, maxCount: 20 },
  pillBottle: { label: 'Pills in a pill bottle', capacity: 6000, maxCount: 16 },
  bottle: { label: 'Glass reagent bottle', capacity: 6000, maxCount: 8 },
};

/** Build the deterministic reaction route for a requested amount of product. */
export function planReverseRecipe(product, requestedUnits, sourcePreferences = {}) {
  if (!knownReagents.has(product) || !Number.isFinite(requestedUnits) || requestedUnits <= 0) return null;
  const requested = Math.round(requestedUnits * 100);
  if (!requested) return null;

  if (!Object.hasOwn(reactions, product)) {
    return directlyAvailable(product)
      ? { product, requested, output: requested, route: [], startingMaterials: { [product]: requested }, sourceChoices: {}, catalysts: {}, leftovers: {}, minTemperature: 0 }
      : null;
  }
  if (directlyAvailable(product) && sourcePreferences[product] === 'stock') {
    return { product, requested, output: requested, route: [], startingMaterials: { [product]: requested }, sourceChoices: {}, catalysts: {}, leftovers: {}, minTemperature: 0 };
  }

  const route = [];
  const startingMaterials = {};
  const catalysts = {};
  const produced = {};
  const consumed = {};
  const visiting = new Set();
  const sourceChoices = {};

  function addRequirement(name, amount) {
    const hasStock = directlyAvailable(name);
    const hasRecipe = Object.hasOwn(reactions, name);
    if (hasStock && hasRecipe) {
      sourceChoices[name] = sourcePreferences[name] === 'synthesize' ? 'synthesize' : 'stock';
      if (sourceChoices[name] === 'synthesize') {
        expand(name, amount);
        return;
      }
    }
    if (hasStock) {
      startingMaterials[name] = (startingMaterials[name] || 0) + amount;
      return;
    }
    if (!hasRecipe || (configuredSourceable && !isSourceable(name))) {
      unavailable.add(name);
      return;
    }
    expand(name, amount);
  }

  function expand(name, amount) {
    const reaction = reactions[name];
    if (!reaction || visiting.has(name)) {
      unavailable.add(name);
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
      if (!directlyAvailable(catalyst) && !Object.hasOwn(reactions, catalyst)) {
        unavailable.add(catalyst);
      }
    }
    visiting.delete(name);
    produced[name] = (produced[name] || 0) + output;
    route.push({ name, batches, output, minTemperature: reaction.minTemperature, maxTemperature: reaction.maxTemperature });
  }

  const unavailable = new Set();
  expand(product, requested);
  if (unavailable.size) return null;
  const leftovers = Object.fromEntries(Object.entries(produced)
    .map(([name, amount]) => [name, amount - (consumed[name] || 0)])
    .filter(([, amount]) => amount > 0));

  return {
    product,
    requested,
    output: produced[product] || 0,
    route,
    startingMaterials,
    sourceChoices,
    catalysts,
    leftovers,
    minTemperature: Math.max(0, ...route.map(({ minTemperature }) => minTemperature || 0)),
  };
}

const step = (action, vessel, extra = {}) => ({
  action, vessel, note: '', reagents: [], count: 1, amount: '', temperature: roomTemperature, sample: '',
  bottlePills: true, pillsPerBottle: 16, keep: 1, source: 'sourced', sourceContainer: sourceContainers[0], ...extra,
});

/** Build editable recipe steps for a multi-product container request. */
export function buildFormulationSteps(requests, containerKey, count, sourcePreferences = {}, materialSourcePreferences = {}, materialContainers = {}, workingContainers = defaultRecipeVessels) {
  const container = formulationContainers[containerKey];
  if (!container || !Number.isInteger(count) || count < 1 || count > container.maxCount || !Array.isArray(requests) || !requests.length) {
    throw new Error('Choose a valid container, quantity, and at least one product.');
  }
  const selected = requests.filter(({ product, amount }) => reverseRecipeProducts.includes(product) && Number.isFinite(amount) && amount > 0);
  if (selected.length !== requests.length || !selected.length) throw new Error('Choose a reaction product and an amount for every row.');
  const requestedVolume = selected.reduce((total, { amount }) => total + Math.round(amount * count * 100), 0);
  const perUnitVolume = selected.reduce((total, { amount }) => total + Math.round(amount * 100), 0);
  if (perUnitVolume > container.capacity || requestedVolume > 600000) {
    throw new Error(`The requested mixture exceeds the ${container.capacity / 100} U per-unit container limit.`);
  }

  const steps = [];
  const workVessel = Object.keys(workingContainers)[0] || 'batch';
  const requestedProducts = {};
  for (const { product, amount } of selected) requestedProducts[product] = (requestedProducts[product] || 0) + Math.round(amount * count * 100);
  for (const { product, amount } of selected) {
    const needed = Math.round(amount * count * 100);
    const plan = planReverseRecipe(product, needed / 100, sourcePreferences);
    if (!plan) throw new Error(`No in-game source or reaction is recorded for ${product}.`);
    const inputs = { ...plan.startingMaterials };
    for (const [name, catalyst] of Object.entries(plan.catalysts)) inputs[name] = Math.max(inputs[name] || 0, catalyst);
    const entries = Object.entries(inputs);

    if (entries.length) {
      for (let offset = 0; offset < entries.length; offset += maxStepIngredients) {
        steps.push(step('mix', workVessel, { reagents: entries.slice(offset, offset + maxStepIngredients)
          .map(([name, value]) => ({ name, amount: value / 100,
            source: Object.hasOwn(materialSources, materialSourcePreferences[name]) ? materialSourcePreferences[name] : 'sourced',
            sourceContainer: sourceContainers.includes(materialContainers[name]) ? materialContainers[name] : sourceContainers[0] })) }));
      }
    } else {
      steps.push(step('mix', workVessel, { reagents: [{ name: product, amount: needed / 100,
        source: Object.hasOwn(materialSources, materialSourcePreferences[product]) ? materialSourcePreferences[product] : 'sourced',
        sourceContainer: sourceContainers.includes(materialContainers[product]) ? materialContainers[product] : sourceContainers[0] }] }));
    }

    const temperatureTargets = [...new Set(plan.route.flatMap(({ minTemperature, maxTemperature }) =>
      [minTemperature, maxTemperature].filter((value) => value != null)))].sort((a, b) => a - b);
    for (const temperature of temperatureTargets) steps.push(step('thermal', workVessel, { temperature }));
  }

  let state = summarizeRecipe(steps, workingContainers).at(-1)?.[workVessel] || {};
  const missing = Object.entries(requestedProducts).find(([name, amount]) => (state[name] || 0) < amount);
  if (missing) throw new Error(`The planned route did not produce enough ${missing[0]}; choose a different source or route.`);
  const unwanted = Object.entries(state).filter(([name]) => !Object.hasOwn(requestedProducts, name));
  for (let offset = 0; offset < unwanted.length; offset += maxStepIngredients) {
    steps.push(step('remove', workVessel, { reagents: unwanted.slice(offset, offset + maxStepIngredients)
      .map(([name, value]) => ({ name, amount: value / 100 })) }));
  }
  const excess = Object.entries(requestedProducts).flatMap(([name, amount]) => (state[name] || 0) > amount
    ? [{ name, amount: (state[name] - amount) / 100 }] : []);
  for (let offset = 0; offset < excess.length; offset += maxStepIngredients) {
    steps.push(step('remove', workVessel, { reagents: excess.slice(offset, offset + maxStepIngredients) }));
  }
  steps.push(step('fill', workVessel, {
    container: containerKey, count, amount: perUnitVolume / 100,
  }));
  const packed = summarizeRecipe(steps, workingContainers).at(-1)?.packed || {};
  const unexpected = Object.keys(packed).filter((name) => !requestedProducts[name]);
  const changed = Object.entries(requestedProducts).some(([name, amount]) => packed[name] !== amount);
  if (changed || unexpected.length) {
    throw new Error('These products react with each other in the final mixture, so it would not match the requested amounts. Try a different combination.');
  }
  return steps;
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

export const recipeVesselName = (vessel, containers = defaultRecipeVessels) => containers?.[vessel]?.label || 'Container';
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
  const containers = Object.fromEntries(Object.entries(document.containers || {}).slice(0, 8).map(([id, vessel]) => {
    if (!/^[a-z][a-z0-9_-]{0,39}$/i.test(id) || !vessel || typeof vessel !== 'object') return [];
    const fallback = defaultRecipeVessels[id] || { label: `Container ${id}`, type: 'beaker120', source: 'sourced' };
    const type = Object.hasOwn(chemistryVessels, vessel.type) ? vessel.type : fallback.type;
    return [id, { label: text(vessel.label, 40) || fallback.label, type,
      source: Object.hasOwn(materialSources, vessel.source) ? vessel.source : 'sourced' }];
  }).filter((entry) => entry.length));
  if (!Object.keys(containers).length) Object.assign(containers, structuredClone(defaultRecipeVessels));
  if (!containers.batch && document.steps.some((step) => step?.vessel === 'batch')) {
    containers.batch = structuredClone(defaultRecipeVessels.batch);
  }
  if (!containers.reserve && document.steps.some((step) => step?.vessel === 'reserve' || step?.targetVessel === 'reserve')) {
    containers.reserve = { label: 'Container B', type: 'beaker120', source: 'sourced' };
  }
  return {
    kind: document.kind, version: 1, name: text(document.name, 120) || 'Chemistry recipe',
    containers,
    steps: document.steps.map((step, index) => {
      if (!step || !Object.hasOwn(recipeActions, step.action)) throw new Error('This recipe has an unsupported step.');
      const { action, reagents, count, amount, temperature, sample } = step;
      if (action === 'keep' && index !== document.steps.length - 1) throw new Error('Taking a container with you must be the final recipe step.');
      const vessel = Object.hasOwn(containers, step.vessel) ? step.vessel : Object.keys(containers)[0];
      const common = { action, vessel, note: text(step.note, 500) };
      if (action === 'transfer') {
        const targetVessel = Object.hasOwn(containers, step.targetVessel) && step.targetVessel !== vessel
          ? step.targetVessel : Object.keys(containers).find((id) => id !== vessel) || '';
        common.targetVessel = targetVessel;
      }
      if (action === 'mix' || action === 'remove') {
        if (!Array.isArray(reagents) || reagents.length > maxStepIngredients || !reagents.length
          || reagents.some((entry) => !entry || !knownReagents.has(entry.name) || !isSourceable(entry.name) || !validAmount(entry.amount))) {
          throw new Error('Each mix or removal step needs a sourceable reagent and valid quantity.');
        }
        return { ...common, reagents: reagents.map(({ name, amount, source, sourceContainer }) => ({ name,
          amount: centi(amount) / 100, source: Object.hasOwn(materialSources, source) ? source : 'sourced',
          sourceContainer: sourceContainers.includes(sourceContainer) ? sourceContainer : sourceContainers[0] })) };
      }
      if (action === 'thermal') {
        if (!validTemperature(temperature)) throw new Error('Set a target from 0 to 500 °C.');
        return { ...common, temperature };
      }
      if (action === 'grind') {
        if (!validGrind(step)) throw new Error('Choose a grinder sample and a count from 1 to 16.');
        return { ...common, sample, count };
      }
      if (action === 'fill') {
        const container = formulationContainers[step.container];
        if (!container || !Number.isInteger(count) || count < 1 || count > container.maxCount
          || !validAmount(amount) || amount > container.capacity / 100) {
          throw new Error('Choose a valid container count and amount within its capacity.');
        }
        return { ...common, container: step.container, count, amount: centi(amount) / 100 };
      }
      if (action === 'pills') {
        if (!validCount(count) || (amount !== '' && amount != null && (!validAmount(amount) || amount > 60))) {
          throw new Error('Each pill-making step needs a valid count and at most 60 U per pill.');
        }
        const bottlePills = step.bottlePills === true
          || (step.bottlePills !== false && !document.steps.slice(index + 1).some((entry) => entry?.action === 'pillBottles'));
        const pillsPerBottle = step.pillsPerBottle ?? 16;
        const keep = step.keep ?? 1;
        if (bottlePills && (!Number.isInteger(pillsPerBottle) || pillsPerBottle < 1 || pillsPerBottle > 16
          || !Number.isInteger(keep) || keep < 0 || keep > count || !Object.hasOwn(materialSources, step.source))) {
          throw new Error('Choose a valid pill count per bottle, retained bottle count, and bottle source.');
        }
        return { ...common, count, amount: amount ? centi(amount) / 100 : '', bottlePills,
          ...(bottlePills ? { pillsPerBottle, keep,
            source: Object.hasOwn(materialSources, step.source) ? step.source : 'sourced' } : {}) };
      }
      if (action === 'bottles') {
        if (!validCount(count) || (amount !== '' && amount != null && (!validAmount(amount) || amount > 60))) {
          throw new Error('Each packaging step needs a valid count and at most 60 U per container.');
        }
        return { ...common, count, amount: amount ? centi(amount) / 100 : '' };
      }
      if (action === 'pillBottles') {
        const pillsPerBottle = step.pillsPerBottle;
        const keep = step.keep;
        if (!validCount(count) || !Number.isInteger(pillsPerBottle) || pillsPerBottle < 1 || pillsPerBottle > 16
          || !Number.isInteger(keep) || keep < 0 || keep > count
          || !Object.hasOwn(materialSources, step.source)) throw new Error('Choose a valid pill-bottle count, pills per bottle, keep amount, and source.');
        return { ...common, count, pillsPerBottle, keep, source: step.source };
      }
      if (action === 'note' && !common.note) throw new Error('Add text to each instruction step.');
      return common;
    }),
  };
}

export function summarizeRecipe(steps, containers = defaultRecipeVessels) {
  const vesselIds = Object.keys(containers || defaultRecipeVessels);
  const vessels = Object.fromEntries(vesselIds.map((id) => [id, {}]));
  const temperatures = Object.fromEntries(vesselIds.map((id) => [id, roomTemperature]));
  function addMixture(vessel, incoming, temperature = roomTemperature) {
    if (!vessels[vessel]) return `Choose a valid container.`;
    const current = vessels[vessel];
    const added = volume(incoming);
    if (!added) return '';
    const capacity = chemistryVessels[containers?.[vessel]?.type]?.capacity || 12000;
    if (volume(current) + added > capacity) return `${containers?.[vessel]?.label || 'Container'} exceeds its ${capacity / 100} U capacity.`;
    temperatures[vessel] = blendTemperature(volume(current), temperatures[vessel], added, temperature);
    combine(current, incoming);
    react(current, temperatures[vessel]);
    return '';
  }
  return steps.map((step, index) => {
    const current = vessels[step.vessel] || {};
    const output = { issue: '', packed: null, dose: 0 };
    if (step.action === 'mix') {
      for (const { name, amount } of step.reagents) {
        if (knownReagents.has(name) && validAmount(amount)) output.issue ||= addMixture(step.vessel, { [name]: centi(amount) });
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
        output.issue ||= addMixture(step.vessel, incoming);
      }
    } else if (step.action === 'transfer') {
      const targetVessel = vessels[step.targetVessel] ? step.targetVessel
        : vesselIds.find((id) => id !== step.vessel);
      if (!volume(current)) output.issue = 'This mixture is empty.';
      else if (!targetVessel) output.issue = 'Add another container before transferring this mixture.';
      else {
        const capacity = chemistryVessels[containers?.[targetVessel]?.type]?.capacity || 12000;
        if (volume(vessels[targetVessel]) + volume(current) > capacity) {
          output.issue = `${containers?.[targetVessel]?.label || 'Container'} exceeds its ${capacity / 100} U capacity.`;
        } else output.issue ||= addMixture(targetVessel, withdraw(current, volume(current)), temperatures[step.vessel]);
      }
    } else if (step.action === 'pillBottles') {
      const pillsMade = steps.slice(0, index + 1).reduce((total, entry) => total
        + (entry.action === 'pills' ? entry.count : 0), 0);
      const pillsUsed = steps.slice(0, index).reduce((total, entry) => total
        + (entry.action === 'pillBottles' ? entry.count * entry.pillsPerBottle : 0), 0);
      if (!Number.isInteger(step.count) || step.count < 1 || step.count > 160
        || !Number.isInteger(step.pillsPerBottle) || step.pillsPerBottle < 1 || step.pillsPerBottle > 16
        || step.count * step.pillsPerBottle > pillsMade - pillsUsed
        || !Number.isInteger(step.keep) || step.keep < 0 || step.keep > step.count) {
        output.issue = 'There are not enough pills for that many bottles, or the kept amount is invalid.';
      } else output.bottled = { count: step.count, pillsPerBottle: step.pillsPerBottle, keep: step.keep,
        left: step.count - step.keep, source: step.source };
    } else if (step.action === 'keep') {
      output.kept = { vessel: step.vessel, mixture: { ...current } };
    } else if (step.action === 'pills' || step.action === 'bottles' || step.action === 'fill') {
      const available = volume(current);
      const capacity = step.action === 'fill' ? formulationContainers[step.container]?.capacity : 6000;
      const maxCount = step.action === 'fill' ? formulationContainers[step.container]?.maxCount : 160;
      const outputCount = step.action === 'pills' && step.bottlePills ? step.count * step.pillsPerBottle : step.count;
      const maxDose = step.action === 'pills' ? 6000 : capacity || 6000;
      const dose = step.amount === '' || step.amount == null ? Math.min(maxDose, Math.floor(available / outputCount)) : centi(step.amount);
      if (!Number.isInteger(step.count) || step.count < 1 || step.count > maxCount || !(dose > 0 && dose <= maxDose)) output.issue = 'Choose a count and a dose within the container limit.';
      else if (dose * outputCount > available) output.issue = `There isn’t enough mixture to make ${outputCount} ${step.action === 'pills' ? 'pills' : 'containers'}.`;
      else {
        output.dose = dose;
        output.packed = withdraw(current, dose * outputCount);
        if (step.action === 'pills' && step.bottlePills) output.bottled = { count: step.count,
          pillsPerBottle: step.pillsPerBottle, keep: step.keep, left: step.count - step.keep, source: step.source };
      }
    }
    if (!volume(current)) temperatures[step.vessel] = roomTemperature;
    return { ...output, temperatures: { ...temperatures }, ...Object.fromEntries(vesselIds.map((id) => [id, { ...vessels[id] }])) };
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
