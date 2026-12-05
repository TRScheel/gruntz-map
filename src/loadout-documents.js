import { documentFileName, downloadDocumentFile, downloadDocumentJson, makeDocumentLink, readDocumentLink } from './shared-document.js';

const loadoutLink = { path: '/loadout', key: 'loadout', label: 'loadout' };
const storageKey = 'gruntzmapper-loadout-library-v1';
const itemKinds = new Set(['With', 'Attach', 'Cell', 'Load']);
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const shortText = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';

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
