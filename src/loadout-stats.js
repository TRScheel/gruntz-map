import { damagePerSecond, numberRange, projectileDamage, statNumber, ticksPerSecond } from './weapon-damage.js';

export const armorLocations = ['Head', 'Chest', 'Groin', 'Arms', 'Hands', 'Legs', 'Feet'];
export const armorTypes = [
  ['bullet', 'Bullet'], ['melee', 'Melee'], ['blast', 'Blast'], ['fire', 'Fire'], ['radiation', 'Rad.'],
];

const carriedSlots = new Set(['leftHand', 'rightHand', 'leftPocket', 'rightPocket', 'suitStorage']);
const attackTime = (ticks) => ticks > 0 ? `${statNumber(ticks / ticksPerSecond)} s` : undefined;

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
  if (weapon.flameRange != null) return { flameRange: `${weapon.flameRange} tiles`, basis: 'Flame range' };
  const shotTime = attackTime(weapon.shotTicks);
  const loaded = (gear.children || []).filter(({ kind, rounds }) => kind === 'Load' && rounds !== 0);
  const ammunition = loaded.map((item) => catalog.get(sources?.get(item)?.slug || item.slug));
  const damage = loaded.length ? ammunition.map((item) => item?.ammoDamage).filter(Number.isFinite) : weapon.compatibleDamage;
  const penetration = loaded.length ? ammunition.map((item) => item?.ammoPenetration).filter(Number.isFinite) : weapon.compatiblePenetration;
  if (!damage?.length) return { basis: 'Ammo damage unavailable', shotTime };
  return {
    ...projectileDamage(damage, weapon.multiplier, weapon.shotTicks),
    shotTime,
    basis: loaded.length ? 'Loaded ammo · base per projectile' : 'Compatible ammo · base per projectile',
    penetration: numberRange(penetration),
  };
}

export function loadoutWeapons(draft, slots, catalog, sources) {
  const weapons = new Map();
  function visit(gear, held = false) {
    const source = sources?.get(gear);
    const slug = source?.slug || gear.slug;
    const item = catalog.get(slug);
    if (item && (item.weapon || (held && (item.meleeForce != null || item.throwDamage != null)))) {
      const adjustments = (gear.children || []).filter(({ kind }) => kind === 'Attach')
        .reduce((sum, part) => sum + (catalog.get(sources?.get(part)?.slug || part.slug)?.attachmentMove || 0), 0);
      const weapon = {
        name: gear.name, slug,
        hidden: gear.hideFromWeaponSummary === true,
        melee: item.meleeForce, thrown: item.throwDamage, ranged: rangedEstimate(item.ranged, gear, catalog, sources),
        meleeDps: damagePerSecond(item.meleeForce, item.swingTicks),
        swingTime: attackTime(item.swingTicks),
        blast: item.explosive?.blast, effects: item.explosive?.effects,
        source: source?.kind,
        wieldPenalty: item.ranged && (item.wieldPenalty != null || adjustments) ? (item.wieldPenalty || 0) + adjustments : undefined,
        wieldModifier: item.ranged && item.wieldPenalty == null && Boolean(adjustments),
      };
      const key = JSON.stringify(weapon);
      const existing = weapons.get(key);
      if (existing) { existing.count++; existing.gearItems.push(gear); }
      else weapons.set(key, { ...weapon, count: 1, gearItems: [gear] });
    }
    for (const child of gear.children || []) {
      if (child.kind === 'With' || child.kind === 'Attach') visit(child);
    }
  }
  for (const { id } of slots) {
    if (draft[id]) visit(draft[id], id === 'leftHand' || id === 'rightHand');
  }
  return [...weapons.values()];
}

export function loadoutMovement(draft, slots, catalog, sources) {
  const entries = [];
  function visit(gear, slot) {
    const definition = catalog.get(sources?.get(gear)?.slug || gear.slug);
    const effect = definition?.movement?.[slot];
    if (effect) entries.push({ name: gear.name, ...effect });
    for (const child of gear.children || []) if (child.kind === 'Attach') visit(child, 'Accessory');
  }
  for (const { id, fits, gameSlot } of slots) if (draft[id]) visit(draft[id], gameSlot || fits);
  return {
    entries,
    penalty: entries.reduce((total, item) => total + item.penalty, 0),
    wieldOffset: entries.reduce((total, item) => total + item.wieldOffset, 0),
  };
}

export const signedTicks = (value) => `${value > 0 ? '+' : ''}${value} ${Math.abs(value) === 1 ? 'tick' : 'ticks'}`;
