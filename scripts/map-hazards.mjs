// Open-ground planning estimates in tiles. These include immediate fire and
// shrapnel where relevant and do not model walls or secondary chain reactions.
const profiles = {
  'Explosion.BatteryCell': { level: 1, radius: 3 },
  'Explosion.BottleBreak': { level: 1, radius: 2 },
  'Explosion.ConsoleBreak': { level: 1, radius: 2 },
  'Explosion.Flashbang': { level: 1, radius: 7 },
  'Explosion.MagazineCookOff': { level: 1, radius: 3 },
  'Explosion.VendorBreak': { level: 1, radius: 3 },
  'Explosion.AmmoCookOff': { level: 2, radius: 6 },
  'Explosion.Fragmentation': { level: 2, radius: 9 },
  'Explosion.FuelCell.Half': { level: 2, radius: 6 },
  'Explosion.FuelCell.Low': { level: 2, radius: 4 },
  'Explosion.FuelTank': { level: 2, radius: 6 },
  'Explosion.Hedp': { level: 2, radius: 9 },
  'Explosion.Hedp.Upp': { level: 2, radius: 4 },
  'Explosion.Incendiary': { level: 2, radius: 6 },
  'Explosion.Landmine': { level: 2, radius: 9 },
  'Explosion.Molotov': { level: 2, radius: 4 },
  'Explosion.PortableFuel': { level: 2, radius: 4 },
  'Explosion.Round40mm.Frag': { level: 2, radius: 9 },
  'Explosion.Round40mm.He': { level: 2, radius: 9 },
  'Explosion.Round40mm.Incendiary': { level: 2, radius: 6 },
  'Explosion.Smes': { level: 2, radius: 6 },
  'Explosion.VehicleBreak': { level: 2, radius: 4 },
  'Explosion.C4': { level: 3, radius: 9 },
  'Explosion.C4.East': { level: 2, radius: 5 },
  'Explosion.FuelCell': { level: 3, radius: 9 },
  'Explosion.FuelCell.Tank': { level: 3, radius: 9 },
  'Explosion.Hydra70': { level: 3, radius: 9 },
};

export function mergeHazards(first, second) {
  if (!first || !second) return first || second;
  return { level: Math.max(first.level, second.level), radius: Math.max(first.radius, second.radius) };
}

export function createHazardLookup(definitions) {
  const cache = new Map();

  function component(id, name) {
    const seen = new Set();
    while (id && !seen.has(id)) {
      seen.add(id);
      const definition = definitions.get(id);
      if (definition?.hazardComponents?.[name]) return definition.hazardComponents[name];
      id = definition?.parent;
    }
    return null;
  }

  return (id) => {
    if (cache.has(id)) return cache.get(id);
    const magazine = component(id, 'Magazine');
    const ammoBox = component(id, 'AmmoBox');
    const fuel = component(id, 'Fuel');
    const cookOff = component(id, 'CookOff');
    let hazard;
    if (magazine?.IsEmptyVariant !== 'true' && ammoBox?.StartCount !== '0' && fuel?.Empty !== id) {
      hazard = mergeHazards(profiles[component(id, 'Explode')?.Explosion], profiles[component(id, 'Fuse')?.Explosion]);
      if (cookOff) {
        const tiers = [cookOff.Light, cookOff.Medium, cookOff.Heavy].filter(Boolean);
        if (tiers.some((tier) => tier?.startsWith('Obj.Structure.GrenadeBox.CookOff.'))) {
          hazard = mergeHazards(hazard, { level: 3, radius: 9 });
        } else if (!hazard) {
          // Fuel cells with an explicit destruction profile already describe their fill state.
          for (const tier of tiers) hazard = mergeHazards(hazard, profiles[component(tier, 'Fuse')?.Explosion]);
          if (!tiers.length && ammoBox) hazard = profiles['Explosion.AmmoCookOff'];
        }
      }
      // Loose grenades can use their armed fuse when fire cooks them off.
      if (id.startsWith('Obj.Item.Explosive.Grenade.')) {
        const armed = component(id, 'Activate')?.SwapTo;
        hazard = mergeHazards(hazard, profiles[component(armed, 'Fuse')?.Explosion]);
      }
    }
    cache.set(id, hazard);
    return hazard;
  };
}
