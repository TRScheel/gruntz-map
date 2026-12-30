const siteName = 'Gruntz Mapper';
const siteOrigin = 'https://gruntzmapper.com';
const metadataBlock = /<!-- page-metadata:start -->[\s\S]*?<!-- page-metadata:end -->/;

export const pageMetadata = new Map([
  ['/', {
    title: siteName,
    description: 'Explore interactive Gruntz maps and the item catalog, compare weapons and equipment, build loadouts, and learn chemistry and medical care.',
  }],
  ['/map', {
    title: 'Map Viewer',
    description: 'Explore Gruntz maps floor by floor, locate items and supplies, and draw tactical plans on the interactive map.',
  }],
  ['/advanced-search', {
    title: 'Advanced Map Search',
    description: 'Find items and map props with category filters, combined queries, and exclusions in Gruntz Mapper.',
  }],
  ['/items', {
    title: 'Item Catalog',
    description: 'Search Gruntz items by name, category, or map. See game definitions and find fixed item placements.',
  }],
  ['/equipment', {
    title: 'Equipment',
    description: 'Compare Gruntz equipment and clothing by slot, with armor, protection, storage, and movement stats.',
  }],
  ['/equipment/armor', {
    title: 'Armor Explainer',
    description: 'Learn how Gruntz armor protection applies to body areas and damage types, how pieces stack, and what ammunition penetration means against PAVN armor.',
  }],
  ['/weapons', {
    title: 'Weapons',
    description: 'Compare Gruntz weapons by type, damage, armor penetration, and other combat stats.',
  }],
  ['/fortifications', {
    title: 'Fortifications',
    description: 'Compare bullet cover, blast damage, and fragmentation for trenches and concrete palisades in Gruntz.',
  }],
  ['/checkerboard', {
    title: 'Checkerboard',
    description: 'Place enemy sprites, emplacements, and armed Marines on a full-screen Gruntz grass grid.',
  }],
  ['/replay', {
    title: 'Local Replay',
    description: 'Replay saved local Gruntz network captures over map terrain with play, pause, stepping, and speed controls.',
  }],
  ['/traits', {
    title: 'Trait Reference',
    description: 'Explore Gruntz character traits, their in-game modifiers, and which classes can have each trait.',
  }],
  ['/defense-guide', {
    title: 'Defense Guide',
    description: 'Plan Gruntz defenses with trenches, obstacles, mines, wire, and overlapping fields of fire.',
  }],
  ['/new-player-guide', {
    title: 'New Player Guide',
    description: 'Learn practical Gruntz survival basics, from staying hydrated and using an extinguisher to handling ammunition hazards and getting help.',
  }],
  ['/tools/replay-logger', {
    title: 'Replay Logger',
    description: 'Capture Gruntz rounds on your computer, open replay files locally, and create replay videos when you request them.',
  }],
  ['/flight-school', {
    title: 'Ground School',
    description: 'Learn Gruntz helicopter startup, instruments, landing, fuel, payload, and engine warnings.',
  }],
  ['/flight-school/cockpit', {
    title: 'Cockpit Dashboard',
    description: 'Explore the Huey cockpit in Gruntz. Select any gauge or caution light to look up its reading.',
  }],
  ['/flight-simulator', {
    title: 'Flight Simulator',
    description: 'Fly a Gruntz helicopter in your browser. Practice startup, takeoff, and maneuvering over Hybrisa Prospera with interactive cockpit instruments.',
  }],
  ['/enemies/incursion', {
    title: 'Incursion Enemies',
    description: 'Learn how PAVN riflemen, leaders, corpsmen, engineers, flamers, and commandos behave in Gruntz Incursion.',
  }],
  ['/enemies/zombies', {
    title: 'Zombie Guide',
    description: 'Look up zombie health, movement, wall climbing, hearing, attacks, and obstacle behavior in Gruntz.',
  }],
  ['/enemies/anomalies', {
    title: 'Anomaly Creatures',
    description: 'Learn the Old One, skitters, behemoths, venators, and archons, with their Gruntz stats and behaviors.',
  }],
  ['/enemies/xenos', {
    title: 'Xeno Guide',
    description: 'Look up facehuggers, larvae, drones, queens, and royal guards, including their movement and hive mechanics.',
  }],
  ['/enemies1', {
    title: 'Enemy Guide Layout 1 · Reference Table',
    description: 'Review Incursion, zombie, anomaly, and Xeno stats in a searchable table with expandable behavior details.',
  }],
  ['/enemies2', {
    title: 'Enemy Guide Layout 2 · Unit Cards',
    description: 'Browse Gruntz enemy stats and spawn rules in a portrait-led card layout.',
  }],
  ['/enemies3', {
    title: 'Enemy Guide Layout 3 · Field Guide',
    description: 'Scan every Gruntz enemy group on one page and expand individual units for full mechanics.',
  }],
  ['/loadout', {
    title: 'Loadout Builder',
    description: 'Plan a Gruntz loadout from role presets, swap equipment, and review protection, carry limits, and weapon stats.',
  }],
  ['/loadout/compare', {
    title: 'Loadout Item Comparison',
    description: 'Compare every item that fits a selected Gruntz loadout slot, then return your choice to the builder.',
  }],
  ['/classes', {
    title: 'Classes',
    description: 'Explore Gruntz class starting gear, packed items, weapon attachments, traits, and trait effects by branch, game mode, and map.',
  }],
  ['/atm-qm', {
    title: 'ATM / QM',
    description: 'Build and share a Gruntz purchase plan with ATM class discounts, delivery fees, and ordered ATM and QM deliveries.',
  }],
  ['/chemistry', {
    title: 'Chemistry Practice',
    description: 'Practice Gruntz chemistry with a virtual dispenser, heater, grinder, and ChemMaster. Learn how to mix and package reagents.',
  }],
  ['/chemistry/recipes', {
    title: 'Chemistry Recipe Builder',
    description: 'Write and share step-by-step Gruntz chemistry recipes, track mixtures and yields, and export recipe cards.',
  }],
  ['/chemistry/consumption', {
    title: 'Consumption Planner',
    description: 'Plan when to take saved chemistry recipes, food, and drinks, then see when their effects are expected to be active in Gruntz.',
  }],
  ['/chemistry/food', {
    title: 'Gruntz Food Guide',
    description: 'Search Gruntz chef recipes, ingredients, meal effects, coffee, and other food and drink.',
  }],
  ['/medical', {
    title: 'Medical Reference',
    description: 'Learn Gruntz first aid, surgery alternatives, and revival. Look up medicines, doses, and overdose thresholds in the Medical Reference.',
  }],
  ['/triage', {
    title: 'Triage Training',
    description: 'Practice Gruntz triage, surgery, and revival in a live simulation with an HF2 scanner and adjustable game speed.',
  }],
]);

const escapeHtml = (value) => value.replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

function itemPageMetadata(item, mapNames) {
  const aliases = item.aliases?.length ? ` (${item.aliases.join(', ')})` : '';
  const category = item.categories[0] || 'Item';
  const locations = mapNames.filter(({ id }) => item.mapCounts?.[id] > 0).map(({ name }) => name);
  return {
    title: `${item.name}${aliases}`,
    description: locations.length
      ? `${item.name}${aliases} · ${category} in Gruntz. View its game definition and find fixed placements on ${locations.join(', ')}.`
      : `${item.name}${aliases} · ${category} in Gruntz. View its game definition and related items in the catalog.`,
  };
}

export function catalogPageMetadata(buckets, mapNames) {
  const items = new Map(buckets.flatMap(({ items }) => Object.entries(items)));
  return new Map(Array.from(items, ([slug, item]) => {
    const canonicalSlug = item.groupSlug || slug;
    return [`/item/${slug}`, {
      ...itemPageMetadata(items.get(canonicalSlug) || item, mapNames),
      canonicalPath: `/item/${canonicalSlug}`,
    }];
  }));
}

export function withPageMetadata(html, pathname, entry = pageMetadata.get(pathname)) {
  if (!entry) return html;
  if (!metadataBlock.test(html)) throw new Error('The HTML template is missing its page metadata block.');

  const title = escapeHtml(pathname === '/' ? entry.title : `${entry.title} | ${siteName}`);
  const description = escapeHtml(entry.description);
  const url = escapeHtml(new URL(entry.canonicalPath || pathname, siteOrigin).href);
  return html.replace(metadataBlock, () => `<!-- page-metadata:start -->
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <link rel="canonical" href="${url}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${siteName}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${url}" />
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <!-- page-metadata:end -->`);
}
