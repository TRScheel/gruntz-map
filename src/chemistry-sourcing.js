import { chemistryVessels } from './chemistry-recipes.js';
import { boozeDispenserReagents, dispenserReagents, sodaDispenserReagents } from './chemistry-practice.js';

const materialBottleName = {
  Acid: 'Sulphuric acid',
  'Coagulation Factor': 'Coagulation Factor',
  'Ossein Extract': 'Ossein Extract',
};

function bottleOffers(name, vendor, catalog) {
  if (!catalog?.entries?.[vendor]) return [];
  const bottle = `${materialBottleName[name] || name} bottle`;
  return catalog.entries[vendor].flatMap((entry) => {
    const direct = entry.name?.toLowerCase() === bottle.toLowerCase();
    const contained = entry.contents?.find(({ name: contentName }) => contentName.toLowerCase() === bottle.toLowerCase());
    if (!direct && !contained) return [];
    return [{ id: entry.id, name: entry.name, price: entry.price || 0,
      capacity: (contained?.count || (direct ? 1 : 0)) * 6000 }];
  }).filter(({ capacity }) => capacity > 0);
}

export function chemistrySourceOptions(name, catalog) {
  const dispenserSources = [
    [dispenserReagents, 'chemDispenser', 'Chemical dispenser'],
    [sodaDispenserReagents, 'sodaDispenser', 'Soda fountain'],
    [boozeDispenserReagents, 'boozeDispenser', 'Booze dispenser'],
  ].filter(([reagents]) => reagents.includes(name)).map(([, value, label]) => ({ value, label }));
  return [
    { value: 'sourced', label: 'Sourced in game' },
    ...dispenserSources,
    ...['atm', 'qm'].filter((vendor) => bottleOffers(name, vendor, catalog).length)
      .map((vendor) => ({ value: vendor, label: vendor.toUpperCase() })),
  ];
}

function bestOffer(name, vendor, catalog) {
  return bottleOffers(name, vendor, catalog).sort((a, b) => a.price / a.capacity - b.price / b.capacity || b.capacity - a.capacity)[0];
}

function addBottledMaterials(packages, steps, vendor, catalog) {
  const amounts = new Map();
  for (const step of steps) {
    if (step.action !== 'mix') continue;
    for (const material of step.reagents || []) {
      if (material.source !== vendor || !material.name || !(Number(material.amount) > 0)) continue;
      amounts.set(material.name, (amounts.get(material.name) || 0) + Math.round(Number(material.amount) * 100));
    }
  }
  const packageNeeds = new Map();
  for (const [name, amount] of amounts) {
    const offer = bestOffer(name, vendor, catalog);
    if (!offer) continue;
    const materials = packageNeeds.get(offer.id) || { ...offer, portions: [] };
    materials.portions.push(Math.ceil(amount / offer.capacity));
    packageNeeds.set(offer.id, materials);
  }
  for (const offer of packageNeeds.values()) {
    const count = Math.max(...offer.portions);
    packages.push({ id: offer.id, vendor, name: offer.name, count, total: offer.price * count * 100 });
  }
}

function vesselOffer(type, vendor, catalog) {
  const exact = {
    beaker500: vendor === 'atm' ? 'high-capacity beaker' : 'bluespace beaker crate',
    beaker60: vendor === 'atm' ? 'box of beakers' : 'chemistry sundries crate',
  }[type];
  const entry = catalog?.entries?.[vendor]?.find(({ name }) => name?.toLowerCase() === exact);
  if (!entry) return null;
  const count = type === 'beaker500' ? (vendor === 'qm' ? 4 : 1)
    : vendor === 'atm' ? 7 : 70;
  return { id: entry.id, name: entry.name, count, price: entry.price || 0 };
}

function pillBottleOffer(vendor, catalog) {
  const entry = catalog?.entries?.[vendor]?.find(({ name }) => name?.toLowerCase()
    === (vendor === 'atm' ? 'box of pill bottles' : 'pill bottle box crate'));
  if (!entry) return null;
  return { id: entry.id, name: entry.name, count: vendor === 'atm' ? 7 : 98, price: entry.price || 0 };
}

export function chemistryVesselSourceOptions(type, catalog) {
  return [
    { value: 'sourced', label: 'Sourced in game' },
    ...['atm', 'qm'].filter((vendor) => Boolean(vesselOffer(type, vendor, catalog)))
      .map((vendor) => ({ value: vendor, label: vendor.toUpperCase() })),
  ];
}

export function chemistryPillBottleSourceOptions(catalog) {
  return [
    { value: 'sourced', label: 'Sourced in game' },
    ...['atm', 'qm'].filter((vendor) => Boolean(pillBottleOffer(vendor, catalog)))
      .map((vendor) => ({ value: vendor, label: vendor.toUpperCase() })),
  ];
}

function addCountedItems(packages, key, count, offer, vendor) {
  if (!offer || count <= 0) return;
  const packageCount = Math.ceil(count / offer.count);
  packages.push({ id: key, vendor, name: offer.name, count: packageCount, total: offer.price * packageCount * 100 });
}

export function quoteChemistryRecipe(recipe, catalog) {
  const packages = [];
  for (const vendor of ['atm', 'qm']) {
    addBottledMaterials(packages, recipe.steps || [], vendor, catalog);
    const vessels = Object.values(recipe.containers || {}).filter(({ source }) => source === vendor);
    const counts = new Map();
    for (const vessel of vessels) counts.set(vessel.type, (counts.get(vessel.type) || 0) + 1);
    for (const [type, count] of counts) {
      const offer = vesselOffer(type, vendor, catalog);
      if (type === 'beaker500' || type === 'beaker60') addCountedItems(packages, `vessel-${vendor}-${type}`, count, offer, vendor);
    }
    const pillBottles = (recipe.steps || []).filter((step) => (step.action === 'pillBottles' || (step.action === 'pills' && step.bottlePills)) && step.source === vendor)
      .reduce((total, step) => total + step.count, 0);
    addCountedItems(packages, `pill-bottles-${vendor}`, pillBottles, pillBottleOffer(vendor, catalog), vendor);
  }
  const atm = packages.filter(({ vendor }) => vendor === 'atm').reduce((total, { total: price }) => total + price, 0);
  const qm = packages.filter(({ vendor }) => vendor === 'qm').reduce((total, { total: price }) => total + price, 0);
  const fee = atm ? Math.round((catalog?.atmRules?.fee || 0) * 100) : 0;
  return { packages, atm, qm, fee, total: atm + qm + fee,
    selectedCount: (recipe.steps || []).reduce((total, step) => total
      + (step.action === 'mix' ? (step.reagents || []).filter(({ source }) => source !== 'sourced').length : 0), 0)
      + Object.values(recipe.containers || {}).filter(({ source }) => source !== 'sourced').length
      + (recipe.steps || []).filter((step) => (step.action === 'pillBottles' || (step.action === 'pills' && step.bottlePills)) && step.source !== 'sourced').length,
  };
}

export const chemistryVesselOptions = Object.entries(chemistryVessels).map(([value, vessel]) => ({ value, label: vessel.label }));
