import { documentFileName, downloadDocumentFile, downloadDocumentJson, makeDocumentLink, readDocumentLink } from './shared-document.js';

const loadoutLink = { path: '/loadout', key: 'loadout', label: 'loadout' };
const storageKey = 'gruntzmapper-loadout-library-v1';
const itemKinds = new Set(['With', 'Attach', 'Cell', 'Load']);
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const shortText = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';

function readMovedSource(source, depth = 0) {
  if (!source || typeof source !== 'object' || depth > 16 || !String(source.id || '').startsWith('included:')
    || !['spawn', 'craft', 'atm', 'qm', 'map'].includes(source.kind)
    || !slugPattern.test(String(source.slug || ''))) return undefined;
  function readIncluded(entries, level) {
    if (!Array.isArray(entries) || level > 16) return undefined;
    return entries.slice(0, 200).flatMap((entry) => {
      if (!entry || typeof entry !== 'object' || !slugPattern.test(String(entry.slug || ''))
        || !itemKinds.has(entry.kind) || !Number.isInteger(entry.count) || entry.count < 1) return [];
      return [{
        slug: entry.slug, kind: entry.kind, count: entry.count,
        rounds: Number.isInteger(entry.rounds) && entry.rounds >= 0 ? entry.rounds : undefined,
        id: shortText(entry.id, 160) || undefined,
        stock: Number.isInteger(entry.stock) && entry.stock > 0 ? entry.stock : undefined,
        children: readIncluded(entry.children, level + 1),
      }];
    });
  }
  const order = source.order && typeof source.order === 'object' ? {
    packId: shortText(source.order.packId, 160), id: shortText(source.order.id, 160),
    price: Number.isFinite(source.order.price) && source.order.price >= 0 ? source.order.price : undefined,
    stock: Number.isInteger(source.order.stock) && source.order.stock > 0 ? source.order.stock : undefined,
  } : undefined;
  return {
    id: shortText(source.id, 160), kind: source.kind, slug: source.slug, label: shortText(source.label, 160),
    cost: Number.isFinite(source.cost) && source.cost >= 0 ? source.cost : undefined,
    order, includes: readIncluded(source.includes, depth + 1),
  };
}

function readRecipeOutput(recipe) {
  if (recipe === undefined) return undefined;
  const name = shortText(recipe?.name, 120);
  if (!name || !['pill', 'bottle', 'container'].includes(recipe.form) || !recipe.mixture || typeof recipe.mixture !== 'object'
    || Array.isArray(recipe.mixture)) throw new Error('The loadout contains invalid recipe contents.');
  const mixture = Object.entries(recipe.mixture);
  if (!mixture.length || mixture.length > 100 || mixture.some(([key, amount]) =>
    !shortText(key, 120) || key.length > 120 || !Number.isInteger(amount) || amount <= 0)
    || mixture.reduce((total, [, amount]) => total + amount, 0) > (recipe.form === 'container' ? 50000 : 6000)) {
    throw new Error('The loadout contains an invalid recipe dose.');
  }
  let costing;
  if (recipe.costing && typeof recipe.costing === 'object') {
    const packages = Array.isArray(recipe.costing.packages) ? recipe.costing.packages.slice(0, 200).flatMap((item) => {
      if (!item || !['atm', 'qm'].includes(item.vendor) || !Number.isInteger(item.count) || item.count < 1
        || !Number.isFinite(item.total) || item.total < 0) return [];
      return [{ id: shortText(item.id, 160), vendor: item.vendor, name: shortText(item.name, 160), count: item.count, total: Math.round(item.total) }];
    }) : [];
    costing = {
      batchId: shortText(recipe.costing.batchId, 200) || undefined,
      packages,
      atm: Number.isFinite(recipe.costing.atm) && recipe.costing.atm >= 0 ? Math.round(recipe.costing.atm) : 0,
      qm: Number.isFinite(recipe.costing.qm) && recipe.costing.qm >= 0 ? Math.round(recipe.costing.qm) : 0,
      fee: Number.isFinite(recipe.costing.fee) && recipe.costing.fee >= 0 ? Math.round(recipe.costing.fee) : 0,
    };
  }
  return { name, form: recipe.form, fill: recipe.fill === true || undefined, mixture: Object.fromEntries(mixture), costing };
}


export function validateLoadoutDocument(document, slots) {
  if (document?.version !== 1 || document.kind !== 'gruntzmapper-loadout' || !document.draft || typeof document.draft !== 'object') {
    throw new Error('This is not a supported loadout document.');
  }
  let count = 0;
  function readItem(item, depth) {
    if (!item || typeof item !== 'object' || depth > 16 || ++count > 3000) throw new Error('This loadout has too many items or levels.');
    const name = shortText(item.name, 160);
    const slug = shortText(item.slug, 200);
    if (!name || (slug && !slugPattern.test(slug))) throw new Error('The loadout contains an invalid item.');
    if (item.children !== undefined && !Array.isArray(item.children)) throw new Error('The loadout contains invalid container contents.');
    const variants = Array.isArray(item.variantSlugs) ? item.variantSlugs.slice(0, 500)
      .filter((variant) => typeof variant === 'string' && variant.length <= 200 && slugPattern.test(variant)) : [];
    return {
      name, slug: slug || undefined,
      kind: itemKinds.has(item.kind) ? item.kind : undefined,
      rounds: Number.isInteger(item.rounds) && item.rounds >= 0 ? item.rounds : undefined,
      spawned: item.spawned === true,
      sourceId: shortText(item.sourceId, 160) || undefined,
      includedFrom: shortText(item.includedFrom, 160) || undefined,
      movedFrom: shortText(item.movedFrom, 160) || undefined,
      hideFromWeaponSummary: item.hideFromWeaponSummary === true || undefined,
      movedSource: readMovedSource(item.movedSource),
      recipe: readRecipeOutput(item.recipe),
      variantSlugs: variants.length > 1 ? variants : undefined,
      children: item.children?.map((child) => readItem(child, depth + 1)),
    };
  }
  return {
    kind: document.kind, version: 1, name: shortText(document.name, 120) || 'Loadout',
    map: shortText(document.map, 24), mode: shortText(document.mode, 40), preset: shortText(document.preset, 100),
    draft: Object.fromEntries(slots.flatMap(({ id }) => Object.hasOwn(document.draft, id)
      ? [[id, readItem(document.draft[id], 0)]] : [])),
  };
}

export const makeLoadoutLink = (document) => makeDocumentLink(document, loadoutLink);

export async function readLoadoutLink(url, slots) {
  const document = await readDocumentLink(url, loadoutLink);
  return new URL(url).hash.startsWith('#loadout=') ? validateLoadoutDocument(document, slots) : null;
}

export const loadoutFileName = (name) => documentFileName(name, 'loadout');
export const downloadLoadoutFile = downloadDocumentFile;
export const downloadLoadoutJson = (document, name) => downloadDocumentJson(document, name, 'loadout');

export function readLoadoutFolders() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    return Array.isArray(saved) ? saved.filter((folder) => folder?.id && folder.name && Array.isArray(folder.loadouts)) : [];
  } catch {
    return [];
  }
}

export function writeLoadoutFolders(folders) {
  localStorage.setItem(storageKey, JSON.stringify(folders));
}
