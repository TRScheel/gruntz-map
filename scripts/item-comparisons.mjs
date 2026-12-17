import { createDefinitionResolver } from './definition-xml.mjs';
import { formatDamage, projectileDamage } from '../src/weapon-damage.js';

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

export function createItemComparisons(catalog, definitions, parseAttributes, ammunition = new Map(), explosions = new Map()) {
  const resolve = createDefinitionResolver(definitions, parseAttributes);

  const magazinesById = new Map();
  const magazinesByGun = new Map();
  const attachmentStates = new Map();
  const roundsByCaliber = new Map();
  for (const { id } of catalog.items) {
    if (id.startsWith('Obj.Item.Attachable.')) {
      const components = resolve(id);
      const swap = fields(components, 'Activate').SwapTo;
      if (swap && find(components, 'Attachment')) {
        if (!attachmentStates.has(swap)) attachmentStates.set(swap, []);
        attachmentStates.get(swap).push(id);
      }
    }
    if (!/^Obj\.Item\.Ammo(?:Magazine|Handful)\./.test(id)) continue;
    const magazine = fields(resolve(id), 'Magazine');
    if (magazine.Handful === 'true' && magazine.Caliber && magazine.Ammo) {
      if (!roundsByCaliber.has(magazine.Caliber)) roundsByCaliber.set(magazine.Caliber, new Set());
      roundsByCaliber.get(magazine.Caliber).add(magazine.Ammo);
    }
    if (!id.startsWith('Obj.Item.AmmoMagazine.')) continue;
    const entry = { ...magazine, id };
    magazinesById.set(id, entry);
    for (const gunId of words(magazine.GunType)) {
      if (!magazinesByGun.has(gunId)) magazinesByGun.set(gunId, []);
      magazinesByGun.get(gunId).push(entry);
    }
  }

  function baseDamage(id) {
    return number(ammunition.get(id)?.Damage);
  }

  function explosionComponent(id, name) {
    const seen = new Set();
    while (id && !seen.has(id)) {
      seen.add(id);
      const definition = explosions.get(id);
      const node = find(definition?.children || [], name);
      if (node) return node.attributes.Remove !== 'true' ? node.attributes : {};
      id = definition?.attributes.Parent;
    }
    return {};
  }

  function explosiveStats(id) {
    const seen = new Set();
    while (id && !seen.has(id)) {
      seen.add(id);
      const components = resolve(id);
      const fuse = fields(components, 'Fuse');
      const explosion = fuse.Explosion || fields(components, 'Explode').Explosion;
      if (explosion) {
        const blast = explosionComponent(explosion, 'Blast');
        const fire = explosionComponent(explosion, 'Fire');
        const flash = explosionComponent(explosion, 'Flash');
        const force = number(blast.Centi);
        return {
          blast: force === null ? undefined : Math.round(force * (number(blast.BruteScale) ?? 1)) / 100,
          effects: [
            fuse.VentsTo || explosion.startsWith('Explosion.Smoke.') ? 'Smoke' : '',
            Object.keys(fire).length ? 'Fire' : '',
            number(flash.BlindSeconds) > 0 ? 'Blinding flash' : '',
          ].filter(Boolean),
        };
      }
      id = fields(components, 'Activate').SwapTo || fields(components, 'Plant').Armed;
    }
    return undefined;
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
    const weapon = Boolean(gun || id.startsWith('Obj.Item.Weapon.'));
    if (weapon && (/\binternal gun\b/i.test(name) || /Internal$/.test(id))) continue;
    const accessory = find(components, 'Accessory');
    const attachment = fields(components, 'Attachment');
    const reagents = find(components, 'Reagents');
    const acceptsReagent = words(reagents?.attributes.Behavior).some((behavior) => ['Drawable', 'Refillable'].includes(behavior))
      && reagents?.attributes.Inert !== 'true' && !find(reagents?.children || [], 'Payload');
    const worn = components.filter(({ name }) => name === 'Worn');
    const storageNode = find(components, 'Storage');
    const storageFilters = (name) => storageNode.children.filter((node) => node.name === name).map(({ attributes }) => attributes.Id).filter(Boolean);
    const armor = fields(components, 'Armor');
    const insulation = fields(components, 'Insulation');
    const thrown = fields(itemComponent?.children || [], 'Throw');
    const melee = number(item.MeleeForceCenti);
    const explosive = id.startsWith('Obj.Item.Explosive.') || fields(components, 'Activate').ArmsThrow === 'true'
      || Boolean(fields(components, 'Plant').Armed) || fields(components, 'Stack').Family === 'land mine';
    const blade = attachment.MeleeIdentity === 'true'
      || (melee > 0 && (item.Sharp === 'true' || number(item.SharpLevel) > 0));
    const feed = fields(gun?.children || [], 'Feed');
    const fire = fields(gun?.children || [], 'Fire');
    const ballistics = fields(gun?.children || [], 'Ballistics');
    const flame = fields(components, 'Flame');
    const handling = fields(gun?.children || [], 'Handling');
    const accepted = (gun?.children || []).filter(({ name }) => name === 'Accepts')
      .map(({ attributes }) => magazinesById.get(attributes.Id)).filter(Boolean);
    const magazines = gun ? [...magazinesByGun].flatMap(([prefix, matches]) => id.startsWith(prefix) ? matches : []).concat(accepted) : [];
    const attachmentIds = gun?.children.filter(({ name }) => name === 'Attach').flatMap(({ attributes: { Id } }) =>
      Id ? [Id, ...(attachmentStates.get(Id) || [])] : []);
    const looseRounds = ['PumpTube', 'Cylinder'].includes(feed.Chamber) ? roundsByCaliber.get(feed.Caliber) : null;
    const compatibleAmmo = gun ? unique([...magazines.map(({ Ammo }) => Ammo), ...(looseRounds || [])]) : [];
    const compatibleDamage = unique(compatibleAmmo.map(baseDamage).filter((value) => value !== null)).sort((a, b) => a - b);
    const multiplier = number(ballistics.DamageMult);
    const shotDelay = number(fire.DelayTicks);
    const storageSlots = [];
    if (item.PocketAlways === 'true') storageSlots.push('Pocket');
    if (item.SuitStoreAlways === 'true') storageSlots.push('SuitStorage');
    if (accessory) storageSlots.push('Accessory');
    if (itemComponent) {
      const storage = storageNode?.attributes;
      const movement = Object.fromEntries(worn.flatMap(({ attributes: { Slot }, children }) => {
        const move = fields(children, 'Move');
        const penalty = number(move.PenaltyTicks) ?? 0;
        const wieldOffset = number(move.WieldOffsetTicks) ?? 0;
        return Slot && (penalty || wieldOffset) ? [[Slot, { penalty, wieldOffset }]] : [];
      }));
      loadout.push({
        id, slug, name, aliases, size: item.Size, storageCost: number(item.StorageCost) ?? undefined,
        slots: unique([...slots, ...storageSlots, 'Hand']),
        accessoryCategory: accessory?.attributes.Category,
        accessoryHost: fields(components, 'AccessoryHost').Categories?.split(/\s+/).filter(Boolean),
        movement: Object.keys(movement).length ? movement : undefined,
        wieldPenalty: number(handling.MovementPenalty) ?? undefined,
        attachmentMove: number(attachment.MovementPenaltyMod) ?? undefined,
        attachmentSlot: number(attachment.Slot) ?? undefined,
        compatibleAttachments: attachmentIds?.length ? unique(attachmentIds) : undefined,
        compatibleMagazines: magazines.length ? unique(magazines.filter(({ Speedloader }) =>
          Speedloader === 'true' ? feed.Chamber === 'Cylinder' : !feed.Chamber || feed.Chamber === 'BoxMag').map(({ id }) => id)) : undefined,
        boxMagazine: gun && (!feed.Chamber || feed.Chamber === 'BoxMag') || undefined,
        reagentCapacity: acceptsReagent ? number(reagents.attributes.Capacity) ?? undefined : undefined,
        storage: storage && {
          slots: number(storage.Slots), space: number(storage.Space), maxSize: storage.MaxItemSize,
          holds: storageFilters('Holds'), oversize: storageFilters('HoldsOversize'), never: storageFilters('HoldsNever'),
        },
        armor: armor.Covers ? {
          covers: words(armor.Covers), bullet: number(armor.BulletPercent), melee: number(armor.MeleePercent),
          blast: number(armor.BlastPercent), fire: number(armor.FirePercent), radiation: number(armor.RadiationPercent),
        } : undefined,
        insulation: insulation.Covers ? {
          covers: words(insulation.Covers), warmth: number(insulation.WarmthDegrees), windproof: number(insulation.WindproofPercent),
        } : undefined,
        weapon: weapon || explosive || blade || undefined,
        meleeForce: melee === null ? undefined : melee / 100,
        swingTicks: number(item.AttackSpeedTicks) ?? undefined,
        throwDamage: number(thrown.Damage) ?? undefined,
        explosive: explosive ? explosiveStats(id) : undefined,
        ammoDamage: baseDamage(fields(components, 'Magazine').Ammo) ?? undefined,
        ammoPenetration: number(ammunition.get(fields(components, 'Magazine').Ammo)?.Penetration) ?? undefined,
        ranged: gun ? {
          multiplier: multiplier ?? 1,
          compatibleDamage,
          compatiblePenetration: unique(compatibleAmmo.map((id) => number(ammunition.get(id)?.Penetration)).filter((n) => n !== null)),
          shotTicks: shotDelay ?? undefined,
          flameRange: number(flame.RangeTiles) ?? undefined,
        } : undefined,
      });
    }
    if (/^Obj\.Item\.(?:Ammo|Spacecash|Explosive|Attachable)/i.test(id)) continue;
    if (weapon) {
      const slotsLabel = slots.map((slot) => slotLabels[slot] || slot).join(', ');
      if (!gun) {
        addRow(weapons, 'Melee', 'Melee', {
          slug, name, slots: slotsLabel, size: item.Size,
          melee: melee === null ? null : melee / 100,
          attackDelay: number(item.AttackSpeedTicks), throwRange: number(thrown.Range), throwDamage: number(thrown.Damage),
        });
        continue;
      }
      const family = /^Obj\.Item\.Weapon\.Gun\.Rifle\.Lmg(?:\.|$)/.test(id) ? 'Hmg' : id.split('.')[4];
      const group = weaponGroups[family] || 'Other ranged weapons';
      const accuracy = fields(gun.children, 'Accuracy');
      const capacities = unique(magazines.map(({ MaxRounds }) => number(MaxRounds)).filter((amount) => amount > 0)).sort((a, b) => a - b);
      const ranged = projectileDamage(compatibleDamage, multiplier ?? 1, shotDelay);
      addRow(weapons, group, group, {
        slug, name, slots: slotsLabel, size: item.Size,
        feed: feedLabels[feed.Chamber] || feed.Chamber,
        caliber: unique([feed.Caliber, ...magazines.map(({ Caliber }) => Caliber)].filter(Boolean)).join(', '),
        capacity: feed.InternalCapacity || capacities.join(', '),
        modes: words(fire.Modes).join(', '), shotDelay, burst: number(fire.BurstAmount),
        rangedDamage: ranged.value != null ? formatDamage(ranged.value, ranged.dps) : undefined,
        damage: multiplier, accuracy: number(accuracy.Mult), scatter: number(accuracy.Scatter),
        wieldDelay: number(handling.WieldDelayTicks), flameRange: number(flame.RangeTiles),
      });
      continue;
    }

    slots.push(...storageSlots);
    if (!slots.length) continue;
    const storage = storageNode?.attributes || {};
    const accepts = unique((storageNode?.children || []).filter(({ name }) => name === 'Holds')
      .map(({ attributes }) => attributes.Id?.replace(/^Obj\.Item\./, '')).filter(Boolean)).join(', ');
    for (const slot of unique(slots)) {
      if (!Object.hasOwn(slotLabels, slot)) continue;
      const wornSlot = worn.find(({ attributes }) => attributes.Slot === slot || (slot === 'Ear' && attributes.Slot === 'EarLeft'));
      const move = fields(wornSlot?.children || [], 'Move');
      addRow(equipment, slot, slotLabels[slot], {
        slug, name, size: item.Size, covers: words(armor.Covers).join(', '),
        insulationCovers: words(insulation.Covers).join(', '), warmth: number(insulation.WarmthDegrees),
        windproof: number(insulation.WindproofPercent),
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
