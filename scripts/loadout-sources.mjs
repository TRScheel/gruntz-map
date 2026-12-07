import { readDefinitionTree } from './definition-xml.mjs';

const containedKinds = { Attach: 'Attach', Cell: 'Cell', Load: 'Load', Prefill: 'With', Slot: 'With', With: 'With' };
const find = (node, name) => node?.children.find((child) => child.name === name);
const quantity = (value) => Number.isInteger(Number(value)) && Number(value) > 0 ? Number(value) : 1;

export function createLoadoutSources(sourcing, definitions, catalog, atmMaps, parseAttributes) {
  const catalogById = new Map(catalog.items.map((item) => [item.id, item]));
  const namesBySlug = new Map(catalog.items.map(({ slug, name }) => [slug, name]));
  const items = Object.fromEntries(catalog.items.filter((item) => item.maps.length).map((item) => [item.slug, { maps: item.maps }]));
  const entityNodes = new Map();
  const purchaseEntries = { atm: [], qm: [] };
  const qmRules = {};
  let atmRules;

  function component(id, name) {
    const seen = new Set();
    for (let current = id; current && !seen.has(current); current = definitions.get(current)?.parent) {
      seen.add(current);
      if (!entityNodes.has(current)) {
        const xml = definitions.get(current)?.declaration;
        entityNodes.set(current, xml ? readDefinitionTree(xml, parseAttributes) : undefined);
      }
      const node = find(entityNodes.get(current), name);
      if (node) return node.attributes.Remove !== 'true' ? node : undefined;
    }
    return undefined;
  }

  function fixedInventory(id) {
    return ['Storage', 'Container', 'SlotRoster'].flatMap((name) => {
      const node = component(id, name);
      if (!node || (name === 'Storage' && node.attributes.SpawnFill !== 'true')) return [];
      return node.children.filter(({ name, attributes }) =>
        (name === 'Prefill' && attributes.Id) || (name === 'Slot' && attributes.Prefill));
    });
  }

  function mergeProducts(products) {
    const goods = new Map();
    for (const { count, ...product } of products) {
      const key = JSON.stringify(product);
      const previous = goods.get(key);
      if (previous) previous.count += count;
      else goods.set(key, { ...product, count });
    }
    return [...goods.values()];
  }

  function product(id, node, kind, seen = new Set()) {
    const item = catalogById.get(id);
    if (!item || seen.has(id)) return null;
    const parents = new Set(seen).add(id);
    const explicit = (node?.children || []).filter((child) => Object.hasOwn(containedKinds, child.name));
    const inventory = explicit.some(({ name }) => name === 'With') ? explicit : [...explicit, ...fixedInventory(id)];
    const children = mergeProducts(inventory.map((child) => product(
      child.attributes.Id || child.attributes.Prefill, child, containedKinds[child.name], parents,
    )).filter(Boolean));
    const rounds = node?.attributes.Rounds;
    return {
      slug: item.slug, kind,
      count: quantity(node?.attributes.Count),
      rounds: rounds === undefined ? undefined : Number(rounds),
      children: children.length ? children : undefined,
    };
  }

  function products(entry) {
    const id = entry.attributes.Def;
    const direct = product(id, entry);
    if (direct) return [direct];
    const parachute = component(id, 'Parachute');
    const delivered = find(parachute, 'Contents')?.children.filter(({ name }) => name === 'Entry');
    const landed = find(parachute, 'Land')?.attributes.Def || id;
    return mergeProducts((delivered?.length ? delivered : fixedInventory(landed))
      .map((node) => product(node.attributes.Def || node.attributes.Id || node.attributes.Prefill, node))
      .filter(Boolean));
  }

  function addOffer(gear, offer, units, path, parentStock = 1) {
    const item = items[gear.slug] ??= {};
    const id = `${offer.id}:${path}`;
    const stock = parentStock * gear.count;
    const children = gear.children || [];
    const containedUnits = children.reduce((total, child) => total + child.count, 0);
    const includes = children.map((child, index) => addOffer(child, offer, units * containedUnits, `${path}.${index}`, stock));
    (item.offers ??= []).push({
      ...offer, id, units, stock, packId: offer.id, includes: includes.length ? includes : undefined,
    });
    return { ...gear, id, stock, children: includes.length ? includes : undefined };
  }

  const qmMaps = [];
  const supportedMaps = new Set(catalog.maps.map(({ id }) => id));
  for (const node of sourcing) {
    const { name, attributes } = node;
    if (/^Test\./i.test(attributes.Id || '')) continue;
    if (name === 'MapModifiers') {
      const supply = find(node, 'FieldSupply');
      if (supportedMaps.has(attributes.Map) && supply) {
        qmMaps.push(attributes.Map);
        qmRules[attributes.Map] = {
          crates: Number(supply.attributes.MaxCratesPerOrder),
          cooldown: Number(supply.attributes.OrderCooldownSeconds),
          sharedFunds: !find(supply, 'PersonalFunds'),
        };
      }
      continue;
    }
    if (name === 'Recipe' || name === 'Construction') {
      const result = catalogById.get(attributes.Result || find(node, 'Output')?.attributes.Def);
      if (result) (items[result.slug] ??= {}).craft = true;
      continue;
    }
    const kind = name === 'AtmCatalog' ? 'atm' : 'qm';
    const plannerCatalog = attributes.Id === (kind === 'atm' ? 'AtmCatalog.Standard' : 'SupplyCatalog.Field');
    if (plannerCatalog && kind === 'atm') {
      const airdrop = find(node, 'Airdrop')?.attributes;
      const landed = find(component(airdrop?.Crate, 'Parachute'), 'Land')?.attributes.Def;
      atmRules = { fee: Number(airdrop?.Fee), slots: Number(component(landed, 'Storage')?.attributes.Slots) };
    }
    const entries = node.children.filter(({ name }) => name === 'Category')
      .flatMap(({ children, attributes }) => children.filter(({ name }) => name === 'Entry')
        .map((entry) => ({ entry, category: attributes.Name })));
    entries.forEach(({ entry, category }, index) => {
      const { Def: id, Display: display, Price: price } = entry.attributes;
      if (price === undefined || !Number.isFinite(Number(price))) return;
      const goods = products(entry);
      const units = goods.reduce((total, item) => total + item.count, 0);
      const definition = definitions.get(id);
      const offer = {
        id: `${kind}:${attributes.Id}:${index}`, kind, price: Number(price),
        label: definition?.displayName || definition?.name || catalogById.get(id)?.name || id,
        stack: quantity(find(entry, 'Stack')?.attributes.Size),
      };
      if (plannerCatalog) {
        const shown = definitions.get(display);
        const stack = component(id, 'Stack')?.attributes;
        const airdrop = Boolean(component(id, 'Parachute'));
        const direct = kind === 'atm' && !airdrop;
        const catalogItem = catalogById.get(display) || catalogById.get(id);
        purchaseEntries[kind].push({
          id, category, price: offer.price,
          name: kind === 'atm' ? shown?.displayName || shown?.name || offer.label : offer.label,
          slug: catalogItem?.slug,
          drop: kind === 'atm' && airdrop,
          pack: direct && stack ? quantity(find(entry, 'Stack')?.attributes.Size ?? stack.Count) : undefined,
          stackMax: direct && stack ? quantity(stack.Max) : undefined,
          contents: goods.flatMap(({ slug, count, children }) =>
            kind === 'qm' || airdrop ? [{ slug, count }] : (children || []).map(({ slug, count }) => ({ slug, count })))
            .map(({ slug, count }) => ({ name: namesBySlug.get(slug) || slug, count })),
        });
      }
      goods.forEach((item, productIndex) => addOffer(item, offer, units, productIndex));
    });
  }
  for (const item of Object.values(items)) {
    if (!item.offers) continue;
    const distinct = new Map();
    for (const { id, ...offer } of item.offers) {
      const key = JSON.stringify(offer);
      if (!distinct.has(key)) distinct.set(key, { id, ...offer });
    }
    item.offers = [...distinct.values()];
  }
  return { items, atmMaps, qmMaps, purchaseEntries, atmRules, qmRules };
}
