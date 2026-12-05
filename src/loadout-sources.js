export const sourceLabels = {
  spawn: 'Starting gear', craft: 'Crafted', atm: 'ATM', qm: 'Quartermaster',
  map: 'Found on map', unavailable: 'Unsourceable', pending: 'Choose source',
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

export function planLoadoutSources(draft, catalog, mapId, mapNames) {
  const byItem = new Map();
  const costs = { atm: 0, qm: 0, pending: 0, unavailable: 0 };
  const atmOrders = new Map();
  const availableOnMap = (maps) => mapId ? maps?.includes(mapId) : maps?.length > 0;

  function visit(item, included) {
    const known = Object.hasOwn(catalog.items, item.slug) ? catalog.items[item.slug] : {};
    const options = [];
    if (item.spawned) options.push({ id: 'spawn', kind: 'spawn', label: sourceLabels.spawn });
    if (known.craft) options.push({ id: 'craft', kind: 'craft', label: sourceLabels.craft });
    if (availableOnMap(known.maps)) options.push({
      id: 'map', kind: 'map',
      label: mapId ? sourceLabels.map : `${sourceLabels.map} · ${known.maps.map((id) => mapNames.get(id) || id).join(', ')}`,
    });
    if (included) options.push(included);
    for (const offer of known.offers || []) {
      const purchaseMaps = offer.kind === 'atm' ? catalog.atmMaps : catalog.qmMaps;
      if (!availableOnMap(purchaseMaps)) continue;
      if (offer.kind === 'qm') {
        const cost = offer.price / offer.units;
        const bundle = offer.units > 1 ? ` · ${offer.units} shares of ${offer.label} (${formatPurchaseCost(offer.price)})` : ` · ${offer.label}`;
        options.push({ ...offer, cost, label: `Quartermaster · ${formatPurchaseCost(cost)} each${bundle}` });
      } else {
        const bundle = offer.stock > 1 ? ` · ${offer.stock} per purchase` : offer.stack > 1 ? ` · Stack of ${offer.stack}` : '';
        options.push({
          ...offer, label: `ATM · ${formatPurchaseCost(offer.price)} for ${offer.label}${bundle}`,
          order: { id: offer.id, packId: offer.packId, price: offer.price, stock: offer.stock },
        });
      }
    }
    const choice = options.find(({ id }) => id === item.sourceId)
      || options.find(({ id }) => id === 'spawn') || included
      || (options.length === 1 ? options[0] : null);
    const kind = choice?.kind || (options.length ? 'pending' : 'unavailable');
    byItem.set(item, { kind, selected: choice?.id || '', label: choice?.label || sourceLabels[kind], options });
    if (choice?.cost != null) costs[kind] += choice.cost;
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
        entry.count > 0 && entry.slug === child.slug && entry.kind === child.kind
        && (child.rounds === undefined || child.rounds === entry.rounds));
      if (match) match.count--;
      visit(child, match ? {
        id: `included:${choice.id}`, kind: choice.kind, label: `Included with ${item.name}`, includes: match.children,
        order: choice.order && { ...choice.order, id: match.id, stock: match.stock },
      } : null);
    }
  }
  for (const item of Object.values(draft)) visit(item, null);
  for (const { price, items } of atmOrders.values()) {
    costs.atm += price * Math.max(...[...items.values()].map(({ stock, used }) => Math.ceil(used / stock)));
  }
  return { byItem, costs };
}
