export const sourceLabels = {
  spawn: 'Starting gear', craft: 'Crafted', atm: 'ATM', qm: 'QM',
  map: 'Found', unavailable: 'Unsourceable', pending: 'Choose source',
};

const dollars = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 2,
});
export const formatPurchaseCost = (amount) => dollars.format(amount);

export function initialGear(item) {
  return {
    ...item,
    spawned: true,
    children: item.children?.map(initialGear),
  };
}

export function restoreStartingSources(item, original) {
  if (!original || item.name !== original.name || item.slug !== original.slug) return item;
  const available = [...(original.children || [])];
  return {
    ...item,
    spawned: item.spawned ?? true,
    children: item.children?.map((child) => {
      const index = available.findIndex((entry) =>
        entry.slug === child.slug && entry.name === child.name && entry.kind === child.kind && entry.rounds === child.rounds);
      return index === -1 ? child : restoreStartingSources(child, available.splice(index, 1)[0]);
    }),
  };
}

export function loadoutSourceOptions(item, catalog, mapId, mapNames) {
  const availableOnMap = (maps) => mapId ? maps?.includes(mapId) : maps?.length > 0;
  if (item.recipe?.fill) return [{ id: 'recipe-fill', kind: 'craft', slug: item.slug, label: 'Filled from saved recipe' }];
  if (item.recipe && !item.recipe.fill) {
    const costing = item.recipe.costing;
    const parts = costing ? [
      costing.atm ? `ATM ${formatPurchaseCost(costing.atm / 100)}` : '',
      costing.qm ? `QM ${formatPurchaseCost(costing.qm / 100)}` : '',
      costing.fee ? `delivery ${formatPurchaseCost(costing.fee / 100)}` : '',
    ].filter(Boolean) : [];
    return [{ id: 'recipe', kind: 'craft', slug: item.slug, costing, label: `Crafted from saved recipe${parts.length ? ` · ${parts.join(' + ')}` : ''}` }];
  }
  const slugs = [...new Set([item.slug, ...(item.variantSlugs || [])])];
  const variants = slugs.flatMap((slug) => Object.hasOwn(catalog.items, slug) ? [{ slug, ...catalog.items[slug] }] : []);
  const options = [];
  const crafted = variants.find(({ craft }) => craft);
  const found = variants.find(({ maps }) => availableOnMap(maps));
  if (crafted) options.push({ id: 'craft', kind: 'craft', slug: crafted.slug, label: sourceLabels.craft });
  if (found) {
    const maps = [...new Set(variants.flatMap(({ maps }) => maps || []))];
    options.push({
      id: 'map', kind: 'map', slug: found.slug,
      label: mapId ? sourceLabels.map : `${sourceLabels.map} · ${maps.map((id) => mapNames.get(id) || id).join(', ')}`,
    });
  }
  for (const { slug, offers } of variants) {
    for (const offer of offers || []) {
      const purchaseMaps = offer.kind === 'atm' ? catalog.atmMaps : catalog.qmMaps;
      if (!availableOnMap(purchaseMaps)) continue;
      if (offer.kind === 'qm') {
        const cost = offer.price / offer.units;
        const bundle = offer.units > 1 ? ` · ${offer.units} shares of ${offer.label} (${formatPurchaseCost(offer.price)})` : ` · ${offer.label}`;
        options.push({ ...offer, slug, cost, label: `${sourceLabels.qm} · ${formatPurchaseCost(cost)} each${bundle}` });
      } else {
        const bundle = offer.stock > 1 ? ` · ${offer.stock} per purchase` : offer.stack > 1 ? ` · Stack of ${offer.stack}` : '';
        options.push({
          ...offer, slug, label: `ATM · ${formatPurchaseCost(offer.price)} for ${offer.label}${bundle}`,
          order: { id: offer.id, packId: offer.packId, price: offer.price, stock: offer.stock },
        });
      }
    }
  }
  return options;
}

export function planLoadoutSources(draft, catalog, mapId, mapNames) {
  const byItem = new Map();
  const costs = { atm: 0, qm: 0, pending: 0, unavailable: 0 };
  const atmOrders = new Map();
  const recipeBatches = new Map();

  function visit(item, included) {
    const options = loadoutSourceOptions(item, catalog, mapId, mapNames);
    if (item.sourceId === 'map' && !options.some(({ id }) => id === 'map')) {
      options.push({ id: 'map', kind: 'map', slug: item.slug, label: sourceLabels.map });
    }
    if (item.spawned) options.unshift({ id: 'spawn', kind: 'spawn', slug: item.slug, label: sourceLabels.spawn });
    if (included) options.push(included);
    const choice = options.find(({ id }) => id === item.sourceId)
      || options.find(({ id }) => id === 'spawn') || item.movedSource || included
      || (options.length === 1 ? options[0] : null);
    const kind = choice?.kind || (options.length ? 'pending' : 'unavailable');
    const slug = choice?.slug || (options.some((option) => option.slug === item.slug) ? item.slug : options[0]?.slug) || item.slug;
    byItem.set(item, { slug, kind, selected: choice?.id || '', label: choice?.label || sourceLabels[kind], options });
    if (choice?.cost != null) costs[kind] += choice.cost;
    if (choice?.costing) {
      const { costing } = choice;
      const batchId = costing.batchId || `recipe:${item.recipe?.name || item.name}:${JSON.stringify(costing.packages || [])}`;
      recipeBatches.set(batchId, costing);
    }
    if (choice?.order) {
      const { packId, id, price, stock } = choice.order;
      if (!atmOrders.has(packId)) atmOrders.set(packId, { price, items: new Map() });
      const { items } = atmOrders.get(packId);
      if (!items.has(id)) items.set(id, { stock, used: 0 });
      items.get(id).used++;
    }
    if (!choice) costs[kind]++;

    const remaining = (choice?.includes || []).map((entry) => ({ ...entry }));
    for (const child of item.children || []) {
      const match = remaining.find((entry) =>
        entry.count > 0 && matchesIncludedItem(entry, child));
      if (match) match.count--;
      visit(child, match ? {
        id: `included:${choice.id}`, kind: choice.kind, slug: match.slug,
        label: `Included with ${item.name}`, includes: match.children,
        order: choice.order && { ...choice.order, id: match.id, stock: match.stock },
      } : null);
    }
  }
  for (const item of Object.values(draft)) visit(item, null);
  for (const { price, items } of atmOrders.values()) {
    costs.atm += price * Math.max(...[...items.values()].map(({ stock, used }) => Math.ceil(used / stock)));
  }
  const recipePackages = new Map();
  let recipeAtmFee = 0;
  for (const costing of recipeBatches.values()) {
    recipeAtmFee = Math.max(recipeAtmFee, costing.fee || 0);
    for (const item of costing.packages || []) {
      const key = `${item.vendor}:${item.id}`;
      const existing = recipePackages.get(key);
      if (!existing || item.count > existing.count) recipePackages.set(key, item);
    }
  }
  for (const item of recipePackages.values()) costs[item.vendor] += item.total / 100;
  costs.atm += recipeAtmFee / 100;
  return { byItem, costs };
}

function matchesIncludedItem(entry, item) {
  return (entry.slug === item.slug || item.variantSlugs?.includes(entry.slug))
    && entry.kind === item.kind && (item.rounds === undefined || item.rounds === entry.rounds)
    && (!item.recipe || item.recipe.fill) && (!item.sourceId || item.sourceId.startsWith('included:'));
}

function occupiesIncludedSlot(child, entry, definition, catalog) {
  if (child.kind !== entry.kind) return false;
  if (entry.kind === 'Load' || entry.kind === 'Cell') return true;
  if (entry.kind !== 'Attach') return false;
  const part = catalog.get(child.slug);
  return (definition.attachmentSlot !== undefined && part?.attachmentSlot === definition.attachmentSlot)
    || (definition.accessoryCategory && part?.accessoryCategory === definition.accessoryCategory);
}

export function fillLoadoutSource(item, choice, catalog) {
  const contents = (item.children || []).filter((child) => !child.includedFrom || child.includedFrom === choice?.id);
  const existing = [...contents];
  for (const entry of choice?.includes || []) {
    const definition = catalog.get(entry.slug);
    for (let i = 0; i < entry.count; i++) {
      const index = existing.findIndex((child) => matchesIncludedItem(entry, child));
      if (index >= 0) {
        const [child] = existing.splice(index, 1);
        fillLoadoutSource(child, { ...entry, includes: entry.children }, catalog);
      } else if (definition && !contents.some((child) => occupiesIncludedSlot(child, entry, definition, catalog))) {
        const child = { slug: entry.slug, name: definition.name, kind: entry.kind, rounds: entry.rounds, includedFrom: choice.id };
        fillLoadoutSource(child, { ...entry, includes: entry.children }, catalog);
        contents.push(child);
      }
    }
  }
  item.children = contents.length ? contents : undefined;
}

export function duplicatePackedGear(item) {
  function clone(gear) {
    const freeSource = gear.sourceId === 'spawn' || gear.sourceId?.startsWith('included:');
    return {
      ...gear,
      spawned: false,
      sourceId: freeSource ? undefined : gear.sourceId,
      movedFrom: undefined,
      movedSource: undefined,
      recipe: gear.recipe && { ...gear.recipe, mixture: { ...gear.recipe.mixture } },
      children: gear.children?.map(clone),
    };
  }
  return { ...clone(item), includedFrom: undefined };
}
