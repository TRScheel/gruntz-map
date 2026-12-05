import { createDefinitionResolver } from './definition-xml.mjs';

const colors = 'black|blue|brown|gray|green|grey|orange|pink|purple|red|tan|white|yellow';
const nameColor = new RegExp(`^(?:${colors})\\s+|\\s+\\((?:${colors})\\)$`, 'i');
const variantSegment = new RegExp(`\\.(?:${colors}|open|closed|alt)$`, 'i');
const normalizedName = (name) => name.trim().replace(nameColor, '').toLowerCase();
const presentation = new Set(['Codex', 'DisplayName', 'Sprite', 'WornSprite', 'Icon', 'HitSound']);
const wornPresentation = new Set(['Icon', 'State', 'WieldedState', 'OffsetX', 'OffsetY', 'PixelX', 'PixelY']);
const storageStates = new Set(['Closed', 'Open', 'Sealed', 'EmptyState', 'GunState']);
const entityIdentityFields = new Set(['Id', 'Parent', 'Name', 'Layer']);

export function groupCatalogItems(items, definitions, parseAttributes) {
  const resolve = createDefinitionResolver(definitions, parseAttributes);
  const byId = new Map(items.map((item) => [item.id, item]));
  const familiesById = new Map();
  for (const item of items) {
    const baseName = normalizedName(item.name);
    let family = item.id;
    while (variantSegment.test(family)) family = family.replace(variantSegment, '');
    for (let parent = family; parent.includes('.');) {
      parent = parent.slice(0, parent.lastIndexOf('.'));
      const ancestor = byId.get(parent);
      if (ancestor && normalizedName(ancestor.name) === baseName) family = parent;
    }
    familiesById.set(item.id, family);
  }

  function canonicalComponent(node, family) {
    const { name, attributes, children } = node;
    if (presentation.has(name) || attributes.Remove === 'true') return null;
    const fields = Object.entries(attributes).filter(([key]) =>
      key !== 'Merge' && !(name === 'Worn' && wornPresentation.has(key)));
    for (const field of fields) {
      const [key, value] = field;
      if (name === 'Storage' && storageStates.has(key) && familiesById.get(value) === family) field[1] = family;
      if (name === 'Armor' && key === 'Covers') field[1] = value.split(/\s+/).sort().join(' ');
    }
    fields.sort(([a], [b]) => a.localeCompare(b));
    return [name, fields, children.map((child) => canonicalComponent(child, family)).filter(Boolean)];
  }

  const candidates = new Map();
  for (const item of items) {
    const key = JSON.stringify([familiesById.get(item.id), normalizedName(item.name)]);
    if (!candidates.has(key)) candidates.set(key, []);
    candidates.get(key).push(item);
  }
  const groups = [];
  for (const family of candidates.values()) {
    if (family.length < 2) continue;
    const equivalences = new Map();
    for (const item of family) {
      const components = resolve(item.id);
      if (!components.length) continue;
      const tag = definitions.get(item.id)?.declaration.match(/^<Entity\b([^>]*)>/)?.[1] || '';
      const entityFields = Object.entries(parseAttributes(tag)).filter(([key]) => !entityIdentityFields.has(key))
        .sort(([a], [b]) => a.localeCompare(b));
      const signature = JSON.stringify([entityFields, components.map((node) => canonicalComponent(node, familiesById.get(item.id)))
        .filter(Boolean).sort(([a], [b]) => a.localeCompare(b))]);
      if (!equivalences.has(signature)) equivalences.set(signature, []);
      equivalences.get(signature).push(item);
    }
    for (const variants of equivalences.values()) {
      if (variants.length < 2) continue;
      variants.sort((a, b) => a.id.length - b.id.length || a.id.localeCompare(b.id));
      const [primary] = variants;
      const names = new Set(variants.map(({ name }) => name.toLowerCase()));
      const name = names.size > 1 ? primary.name.replace(nameColor, '') : primary.name;
      const mapCounts = {};
      for (const { mapCounts: counts } of variants) {
        for (const [map, count] of Object.entries(counts)) mapCounts[map] = (mapCounts[map] || 0) + count;
      }
      groups.push({
        slug: primary.slug, name, mapCounts,
        variants: variants.map(({ id, slug, name, maps }) => ({ id, slug, name, maps })),
      });
    }
  }
  return groups;
}
