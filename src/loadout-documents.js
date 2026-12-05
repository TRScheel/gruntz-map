export const maxLoadoutLinkLength = 8000;
const documentLimit = 1024 * 1024;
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

async function streamBytes(stream, limit) {
  const reader = stream.getReader(), chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new Error('This loadout is too large for a share link. Export it as JSON instead.');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}

export async function makeLoadoutLink(document) {
  if (typeof CompressionStream === 'undefined') throw new Error('This browser cannot create a compressed link. Export the loadout as JSON instead.');
  const bytes = await streamBytes(new Blob([JSON.stringify(document)]).stream().pipeThrough(new CompressionStream('gzip')), 6000);
  const base64 = btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  const url = new URL('/loadout', location.origin);
  url.hash = `loadout=${base64}`;
  if (url.href.length > maxLoadoutLinkLength) throw new Error('This loadout is too large for a share link. Export it as JSON instead.');
  return url.href;
}

export async function readLoadoutLink(url, slots) {
  const { href, hash } = new URL(url);
  if (!hash.startsWith('#loadout=')) return null;
  if (href.length > maxLoadoutLinkLength) throw new Error('This loadout link is too long.');
  if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot open compressed loadout links.');
  const base64 = hash.slice('#loadout='.length);
  if (!/^[a-z0-9_-]+$/i.test(base64)) throw new Error('This loadout link contains invalid data.');
  const compressed = Uint8Array.from(atob(base64.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0));
  const bytes = await streamBytes(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip')), documentLimit);
  return validateLoadoutDocument(JSON.parse(new TextDecoder().decode(bytes)), slots);
}

export const loadoutFileName = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'loadout';

export function downloadLoadoutFile(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadLoadoutJson(document, name) {
  downloadLoadoutFile(new Blob([JSON.stringify(document, null, 2)], { type: 'application/json' }), `${loadoutFileName(name)}.json`);
}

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

export async function readLoadoutFile(file) {
  if (file.size > 5 * documentLimit) throw new Error('Choose a loadout file smaller than 5 MB.');
  return JSON.parse(await file.text());
}
