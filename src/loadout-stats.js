export const armorLocations = ['Head', 'Chest', 'Groin', 'Arms', 'Hands', 'Legs', 'Feet'];
export const armorTypes = [
  ['bullet', 'Bullet'], ['melee', 'Melee'], ['blast', 'Blast'], ['fire', 'Fire'], ['radiation', 'Rad.'],
];

const carriedSlots = new Set(['leftHand', 'rightHand', 'leftPocket', 'rightPocket', 'suitStorage']);

export function loadoutArmor(draft, catalog, sources) {
  const protection = Object.fromEntries(armorLocations.map((location) => [location, {}]));
  function add(item) {
    const armor = catalog.get(sources?.get(item)?.slug || item.slug)?.armor;
    for (const location of armor?.covers || []) {
      if (!Object.hasOwn(protection, location)) continue;
      for (const [type] of armorTypes) {
        const value = armor[type];
        if (value == null || value <= (protection[location][type]?.value ?? -Infinity)) continue;
        protection[location][type] = { value, item: item.name };
      }
    }
    for (const child of item.children || []) if (child.kind === 'Attach') add(child);
  }
  for (const [slot, item] of Object.entries(draft)) if (!carriedSlots.has(slot)) add(item);
  return protection;
}

function rangedEstimate(weapon, gear, catalog, sources) {
  if (!weapon) return null;
  if (weapon.flameRange != null) return { value: `${weapon.flameRange} tiles`, basis: 'Flame range' };
  const loaded = (gear.children || []).filter(({ kind, rounds }) => kind === 'Load' && rounds !== 0);
  const damage = loaded.length
    ? loaded.map((item) => catalog.get(sources?.get(item)?.slug || item.slug)?.ammoDamage).filter(Number.isFinite)
    : weapon.compatibleDamage;
  if (!damage?.length) return { value: '—', basis: 'Ammo damage unavailable' };
  const scaled = damage.map((n) => Math.round(n * weapon.multiplier * 100) / 100);
  const low = Math.min(...scaled), high = Math.max(...scaled);
  return {
    value: low === high ? String(low) : `${low}–${high}`,
    basis: loaded.length ? 'Loaded ammo · base per projectile' : 'Compatible ammo · base per projectile',
  };
}

export function loadoutWeapons(draft, slots, catalog, sources) {
  const weapons = new Map();
  function visit(gear, location, held = false) {
    const source = sources?.get(gear);
    const slug = source?.slug || gear.slug;
    const item = catalog.get(slug);
    if (item && (item.weapon || (held && (item.meleeForce != null || item.throwDamage != null)))) {
      const weapon = {
        name: gear.name, slug, location,
        melee: item.meleeForce, thrown: item.throwDamage, ranged: rangedEstimate(item.ranged, gear, catalog, sources),
        blast: item.explosive?.blast, effects: item.explosive?.effects,
        source: source?.kind,
      };
      const key = JSON.stringify(weapon);
      const existing = weapons.get(key);
      if (existing) existing.count++;
      else weapons.set(key, { ...weapon, count: 1 });
    }
    for (const child of gear.children || []) {
      if (child.kind === 'With' || child.kind === 'Attach') visit(child, `${location} › ${gear.name}`);
    }
  }
  for (const { id, label } of slots) {
    if (draft[id]) visit(draft[id], label, id === 'leftHand' || id === 'rightHand');
  }
  return [...weapons.values()];
}
