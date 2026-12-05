const weaponGroups = {
  Rifle: 'Rifles',
  Smg: 'Submachine guns',
  Pistol: 'Pistols',
  Revolver: 'Revolvers',
  Shotgun: 'Shotguns',
  Launcher: 'Launchers',
  Flamer: 'Flamethrowers',
  Energy: 'Energy weapons',
  Hmg: 'Machine guns',
  Minigun: 'Machine guns',
};

const slotLabels = {
  Head: 'Head', Eyes: 'Eyes', Ear: 'Ears', Mask: 'Mask', Uniform: 'Uniform', Suit: 'Suit',
  Gloves: 'Gloves', Shoes: 'Footwear', Back: 'Back', Belt: 'Belt', Pocket: 'Pouches and pockets',
  Id: 'ID', SuitStorage: 'Suit storage', Accessory: 'Accessories',
};

const feedLabels = { BoxMag: 'Box magazine', PumpTube: 'Tube magazine', Cylinder: 'Cylinder' };

function readComponents(declaration, parseAttributes) {
  const xml = declaration.replace(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>/g, '');
  const tree = { children: [] };
  const stack = [tree];
  for (const [, closing, name, body] of xml.matchAll(/<(\/?)([\w.-]+)\b((?:[^<>"']|"[^"]*"|'[^']*')*)>/g)) {
    if (closing) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const node = { name, attributes: parseAttributes(body), children: [] };
    stack.at(-1).children.push(node);
    if (!body.endsWith('/')) stack.push(node);
  }
  return tree.children[0]?.children || [];
}

function componentKey({ name, attributes }) {
  return name + ':' + (attributes.Slot || attributes.Id || '');
}

function mergeComponents(inherited, declared) {
  const components = new Map(inherited.map((node) => [componentKey(node), node]));
  for (const node of declared) {
    const key = componentKey(node);
    const previous = components.get(key);
    components.set(key, previous && node.attributes.Merge === 'true' ? {
      name: node.name,
      attributes: { ...previous.attributes, ...node.attributes },
      children: mergeComponents(previous.children, node.children),
    } : node);
  }
  return [...components.values()];
}

const find = (nodes, name) => nodes.find((node) => node.name === name);
const fields = (nodes, name) => find(nodes, name)?.attributes || {};
const words = (value) => value?.trim().split(/\s+/).filter(Boolean) || [];
const number = (value) => value != null && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
const unique = (values) => [...new Set(values)];

function addRow(groups, id, label, row) {
  if (!groups.has(id)) groups.set(id, { id, label, rows: new Map() });
  const rows = groups.get(id).rows;
  const { slug, ...comparison } = row;
  const key = JSON.stringify(comparison);
  const previous = rows.get(key);
  if (previous) previous.variantSlugs.push(slug);
  else rows.set(key, { slug, ...comparison, variantSlugs: [slug] });
}

function groupList(groups) {
  return [...groups.values()].map(({ id, label, rows }) => ({
    id, label, rows: [...rows.values()].map((row) => ({ ...row, variants: row.variantSlugs.length })),
  }));
}

export function createItemComparisons(catalog, definitions, parseAttributes) {
  const resolved = new Map();
  function resolve(id, ancestors = new Set()) {
    if (resolved.has(id)) return resolved.get(id);
    const definition = definitions.get(id);
    if (!definition || ancestors.has(id)) return [];
    const local = readComponents(definition.declaration, parseAttributes);
    const inherited = resolve(definition.parent, new Set(ancestors).add(id));
    const components = mergeComponents(inherited, local);
    resolved.set(id, components);
    return components;
  }

  const magazinesById = new Map();
  const magazinesByGun = new Map();
  for (const { id } of catalog.items) {
    if (!id.startsWith('Obj.Item.AmmoMagazine.')) continue;
    const magazine = fields(resolve(id), 'Magazine');
    magazinesById.set(id, magazine);
    for (const gunId of words(magazine.GunType)) {
      if (!magazinesByGun.has(gunId)) magazinesByGun.set(gunId, []);
      magazinesByGun.get(gunId).push(magazine);
    }
  }

  const equipment = new Map(), weapons = new Map();
  const loadout = [];
  const items = [...catalog.items].sort((a, b) => a.id.length - b.id.length || a.id.localeCompare(b.id));
  for (const { id, slug, name, aliases } of items) {
    if (/^abstract\b/i.test(name)) continue;
    const components = resolve(id);
    if (find(components, 'NeverHeld')) continue;
    const itemComponent = find(components, 'Item');
    const item = itemComponent?.attributes || {};
    const slots = words(item.Slots);
    const gun = find(components, 'Gun');
    const weapon = gun || id.startsWith('Obj.Item.Weapon.');
    if (weapon && (/\binternal gun\b/i.test(name) || /Internal$/.test(id))) continue;
    const accessory = find(components, 'Accessory');
    const storageNode = find(components, 'Storage');
    const storageSlots = [];
    if (item.PocketAlways === 'true') storageSlots.push('Pocket');
    if (item.SuitStoreAlways === 'true') storageSlots.push('SuitStorage');
    if (accessory) storageSlots.push('Accessory');
    if (itemComponent) {
      const storage = storageNode?.attributes;
      loadout.push({
        id, slug, name, aliases, size: item.Size,
        slots: unique([...slots, ...storageSlots, 'Hand']),
        storage: storage && { slots: number(storage.Slots), space: number(storage.Space), maxSize: storage.MaxItemSize },
      });
    }
    if (/^Obj\.Item\.(?:Ammo|Spacecash|Explosive|Attachable)/i.test(id)) continue;
    if (weapon) {
      const slotsLabel = slots.map((slot) => slotLabels[slot] || slot).join(', ');
      if (!gun) {
        const thrown = fields(find(components, 'Item')?.children || [], 'Throw');
        const melee = number(item.MeleeForceCenti);
        addRow(weapons, 'Melee', 'Melee', {
          slug, name, slots: slotsLabel, size: item.Size,
          melee: melee === null ? null : melee / 100,
          attackDelay: number(item.AttackSpeedTicks), throwRange: number(thrown.Range), throwDamage: number(thrown.Damage),
        });
        continue;
      }
      const family = /^Obj\.Item\.Weapon\.Gun\.Rifle\.Lmg(?:\.|$)/.test(id) ? 'Hmg' : id.split('.')[4];
      const group = weaponGroups[family] || 'Other ranged weapons';
      const feed = fields(gun.children, 'Feed');
      const fire = fields(gun.children, 'Fire');
      const accuracy = fields(gun.children, 'Accuracy');
      const handling = fields(gun.children, 'Handling');
      const ballistics = fields(gun.children, 'Ballistics');
      const accepted = gun.children.filter(({ name }) => name === 'Accepts')
        .map(({ attributes }) => magazinesById.get(attributes.Id)).filter(Boolean);
      const alternateState = fields(gun.children, 'EmptySwap').To;
      const magazines = [...(magazinesByGun.get(id) || []), ...(magazinesByGun.get(alternateState) || []), ...accepted];
      const capacities = unique(magazines.map(({ MaxRounds }) => number(MaxRounds)).filter((amount) => amount > 0)).sort((a, b) => a - b);
      addRow(weapons, group, group, {
        slug, name, slots: slotsLabel, size: item.Size,
        feed: feedLabels[feed.Chamber] || feed.Chamber,
        caliber: unique([feed.Caliber, ...magazines.map(({ Caliber }) => Caliber)].filter(Boolean)).join(', '),
        capacity: feed.InternalCapacity || capacities.join(', '),
        modes: words(fire.Modes).join(', '), shotDelay: number(fire.DelayTicks), burst: number(fire.BurstAmount),
        damage: number(ballistics.DamageMult), accuracy: number(accuracy.Mult), scatter: number(accuracy.Scatter),
        wieldDelay: number(handling.WieldDelayTicks), flameRange: number(fields(components, 'Flame').RangeTiles),
      });
      continue;
    }

    slots.push(...storageSlots);
    if (!slots.length) continue;
    const armor = fields(components, 'Armor');
    const storage = storageNode?.attributes || {};
    const worn = components.filter(({ name }) => name === 'Worn');
    const accepts = unique((storageNode?.children || []).filter(({ name }) => name === 'Holds')
      .map(({ attributes }) => attributes.Id?.replace(/^Obj\.Item\./, '')).filter(Boolean)).join(', ');
    for (const slot of unique(slots)) {
      if (!Object.hasOwn(slotLabels, slot)) continue;
      const wornSlot = worn.find(({ attributes }) => attributes.Slot === slot || (slot === 'Ear' && attributes.Slot === 'EarLeft'));
      const move = fields(wornSlot?.children || [], 'Move');
      addRow(equipment, slot, slotLabels[slot], {
        slug, name, size: item.Size, covers: words(armor.Covers).join(', '),
        bullet: number(armor.BulletPercent), melee: number(armor.MeleePercent), blast: number(armor.BlastPercent),
        fire: number(armor.FirePercent), radiation: number(armor.RadiationPercent),
        storage: number(storage.Slots), space: number(storage.Space), maxSize: storage.MaxItemSize,
        accepts, move: number(move.PenaltyTicks), accessory: accessory?.attributes.Category,
      });
    }
  }

  const slots = groupList(equipment).sort((a, b) => Object.keys(slotLabels).indexOf(a.id) - Object.keys(slotLabels).indexOf(b.id));
  const types = groupList(weapons).sort((a, b) => a.id === 'Rifles' ? -1 : b.id === 'Rifles' ? 1 : a.label.localeCompare(b.label));
  loadout.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  return { equipment: slots, weapons: types, loadout };
}
