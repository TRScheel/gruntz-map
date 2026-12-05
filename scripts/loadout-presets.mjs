import { readDefinitionTree } from './definition-xml.mjs';
import { spacecashDenomination, spacecashId } from '../src/item-search.js';

const gearKinds = new Set(['With', 'Attach', 'Load', 'Cell']);

export function createLoadoutPresets(loadoutXml, modeXml, catalog, parseAttributes) {
  const children = (xml) => readDefinitionTree(xml, parseAttributes)?.children || [];
  const modes = modeXml.flatMap(children)
    .filter(({ name, attributes }) => name === 'Mode' && attributes.Id)
    .map(({ attributes }) => ({
      id: attributes.Id, name: (attributes.Name || attributes.Id).replace(/([a-z])([A-Z])/g, '$1 $2'),
    }));
  const modeIds = new Set(modes.map(({ id }) => id));
  const mapIds = new Set(catalog.maps.map(({ id }) => id));
  const items = new Map(catalog.items.map((item) => [item.id, item]));

  function gear({ name, attributes, children }) {
    const amount = spacecashDenomination(attributes.Id);
    const item = items.get(amount == null ? attributes.Id : spacecashId);
    const contents = children.filter(({ name, attributes }) => gearKinds.has(name) && attributes.Id).map(gear);
    return {
      slug: item?.slug,
      name: amount == null ? item?.name || attributes.Id : `$${amount.toLocaleString('en-US')}`,
      kind: name === 'Equip' ? undefined : name,
      rounds: attributes.Rounds === undefined ? undefined : Number(attributes.Rounds),
      children: contents.length ? contents : undefined,
    };
  }

  const presets = [];
  for (const { name, attributes, children: entries } of children(loadoutXml)) {
    if (name !== 'Loadout' || !attributes.Id || attributes.Abstract === 'true') continue;
    const availableModes = [...new Set(entries.filter(({ name }) => name === 'GameMode')
      .map(({ attributes }) => attributes.Def).filter((id) => modeIds.has(id)))];
    const availableMaps = [...new Set(entries.filter(({ name }) => name === 'Spawn')
      .map(({ attributes }) => attributes.Map).filter((id) => mapIds.has(id)))];
    // Presets listed in the player picker must have both a mode and a player spawn.
    if (!availableModes.length || !availableMaps.length) continue;
    const equipment = Object.fromEntries(entries
      .filter(({ name, attributes }) => name === 'Equip' && attributes.Id && attributes.Slot)
      .map((entry) => [entry.attributes.Slot, gear(entry)]));
    presets.push({
      id: attributes.Id,
      name: entries.find(({ name }) => name === 'Name')?.attributes.Text?.replace(/^~/, '') || attributes.Id,
      branch: attributes.Branch || 'Other',
      modes: availableModes,
      maps: availableMaps,
      equipment,
    });
  }
  return { modes, maps: catalog.maps, presets };
}
