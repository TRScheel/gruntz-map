import { spacecashDenomination, spacecashId } from './item-search.js';

const stockPlastic = /^obj\.item\.explosive\.plastic(?:\.armed|\.hybrisa\.mining)?$/i;
const riotCharge = /^obj\.item\.explosive\.plastic\.breachingcharge\.rubber(?:\.|$)/i;
const realGun = /^obj\.item\.weapon\.gun\.(?!smg\.nailgun(?:\.|$)|flare(?:\.|$))/i;
const rifle = /^obj\.item\.weapon\.gun\.rifle(?:\.|$)/i;
const magazine = /^obj\.item\.(?:ammomagazine|ammobox\.magazine(?!\.misc\.mre(?:\.|$)))(?:\.|$)/i;
const medical = /^obj\.item\.(?:stack\.medical|tool\.surgery|device\.(?:healthanalyzer|helmetvisor\.medical|defibrillator(?!\.synthetic))|reagentcontainer\.(?:blood|syringe|hypospray\.autoinjector)|storage\.(?:firstaid|surgicaltray|syringecase|pouch\.(?:medical|medkit|firstaid|syringe|autoinjector)|belt\.medical)|clothing\.mask\.(?:breath\.medical|surgical)|roller\.(?:surgical|medevac)|tool\.bodybag)(?:\.|$)/i;

const plurals = new Map(Object.entries({ boxes: 'box', batteries: 'battery', supplies: 'supply', knives: 'knife', shelves: 'shelf' }));

function words(value, singular = true) {
  const normalized = value.toLowerCase().normalize('NFKC').replace(/[‐‑‒–—−]/g, '-')
    .replace(/\b(ab|[abo])\s*-(?=\s|$)/g, '$1 negative')
    .replace(/\+/g, ' plus ')
    .replace(/\b([a-z]+)-(\d)/g, '$1$2')
    .replace(/[_/]/g, ' ');
  return (normalized.match(/[a-z0-9]+/g) || []).map((word) => {
    if (!singular) return word;
    if (plurals.has(word)) return plurals.get(word);
    if (word.length > 3 && /[a-z]s$/.test(word) && !/(?:ss|us|is|as)$/.test(word)) return word.slice(0, -1);
    return word;
  });
}

const aliases = new Map();
function addAliases(key, entries) {
  for (const entry of [key, ...entries]) aliases.set(words(entry).join(' '), key);
}

addAliases('item', ['items', 'all items']);
addAliases('cash', ['spacecash', 'space cash', 'money', 'dollar', 'credits']);
addAliases('cash card', ['credit card']);
addAliases('money bag', ['moneybag']);
addAliases('c4', ['c-4', 'c 4', 'plastic explosive', 'explosive plastic', 'plastic charge']);
addAliases('riot charge', ['x17', 'x-17', 'x17 riot charge']);
addAliases('medical', ['medical supplies', 'meds', 'med', 'med gear', 'medical gear']);
addAliases('weapon', ['weapons']);
addAliases('gun', ['guns']);
addAliases('gear', ['equipment']);
addAliases('ammo', ['ammunition']);
addAliases('magazine', ['mag']);
addAliases('m41a magazine', ['m41a mag']);
addAliases('m16 magazine', ['m16 mag']);
addAliases('ak47 magazine', ['ak47 mag']);
addAliases('tool', ['tools']);
addAliases('health analyzer', ['hf2', 'hf-2']);
addAliases('defibrillator', ['defib', 'aed']);
addAliases('blood pack', ['blood bag']);
addAliases('gauze', ['bandage', 'roll of gauze']);
addAliases('surgical line', ['suture']);
addAliases('synth graft', ['synthgraft']);
addAliases('first aid', ['first aid kit', 'medkit']);
addAliases('entrenching tool', ['e-tool', 'etool']);
addAliases('autoinjector', ['injector', 'auto injector']);
addAliases('wirecutters', ['wire cutter', 'wire cutters', 'wirecutter']);
addAliases('welder', ['welding tool']);
addAliases('toolbox', ['tool box']);
addAliases('jerrycan', ['jerry can']);
addAliases('power cell', ['battery']);
addAliases('high capacity power cell', ['high capacity cell']);
addAliases('apc', ['area power controller']);
addAliases('chem dispenser', ['chemical dispenser']);
addAliases('chemmaster', ['chem master']);
addAliases('barricade', ['cade']);
addAliases('sandbag wall', ['sandbag barricade']);
addAliases('elevator', ['lift']);
addAliases('landing zone', ['lz']);
addAliases('vending machine', ['vendor']);
addAliases('smg', ['submachine gun', 'submachinegun']);
addAliases('nvg', ['night vision', 'night vision goggles']);
addAliases('armor', ['armour']);
addAliases('flashlight', ['torch']);
addAliases('frag grenade', ['frag', 'fragmentation grenade']);
addAliases('o negative blood', ['o- blood', 'o negative blood bag', 'o- blood pack']);

const medicines = {
  dexalin: { alias: 'dex', labels: ['dexalin'], ids: /\.dexalin$/i },
  'dexalin plus': { alias: 'dex+', labels: ['dexalin plus'], ids: /\.dexalinp$/i },
  bicaridine: { alias: 'bica', labels: ['bicaridine'], ids: /\.bicaridine$/i },
  meralyne: { alias: 'mera', labels: ['meralyne'], ids: /\.meralyne$/i },
  kelotane: { alias: 'kelo', labels: ['kelotane'], ids: /\.kelotane$/i },
  dylovene: { alias: 'dylo', labels: ['dylovene', 'anti toxin'], ids: /\.(?:antitox|antitoxin|dylovene)$/i },
  tricordrazine: { alias: 'tricord', labels: ['tricordrazine'], ids: /\.(?:tricord|tricordrazine)$/i },
  epinephrine: { alias: 'epi', labels: ['epinephrine'], ids: /\.(?:adrenaline|epinephrine)$/i },
  inaprovaline: { alias: 'inap', labels: ['inaprovaline'], ids: /\.inaprovaline$/i },
  coagulex: { alias: 'coag', labels: ['coagulex'], ids: /\.coagulex$/i },
  ketamine: { alias: 'ket', labels: ['ketamine'], ids: /\.ketamine$/i },
  oxycodone: { alias: 'oxy', labels: ['oxycodone'], ids: /\.oxycodone$/i },
  tramadol: { alias: 'tram', labels: ['tramadol'], ids: /\.tramadol$/i },
  peridaxon: { alias: 'peri', labels: ['peridaxon'], ids: /\.peridaxon$/i },
  osteracil: { alias: 'oste', labels: ['osteracil'], ids: /\.osteracil$/i },
};

for (const [key, { alias }] of Object.entries(medicines)) addAliases(key, [alias]);

const familySearches = {
  gun: realGun,
  gear: /^obj\.item\.(?:clothing(?!\.mask\.cigarette(?:\.|$))|armor|storage\.(?:belt|pouch|backpack)|device\.(?:helmetvisor|radio))(?:\.|$)/i,
  ammo: /^obj\.item\.(?:ammomagazine|ammobox|ammohandful|ammo\.(?:belt|box))(?:\.|$)/i,
  magazine,
  'rifle magazine': /^obj\.item\.ammomagazine\.rifle(?:\.|$)/i,
  'shotgun shell': /^obj\.item\.(?:ammomagazine\.shotgun|ammobox\.magazine\.shotgun|ammohandful\.(?:buckshot|beanbag|flechette|incendiary|slug))(?:\.|[a-z]|$)/i,
  tool: /^obj\.item\.tool(?:\.(?!candle|lighter|match|pen|soap|stamp|warningcone|wetsign)|$)/i,
  rifle,
  pistol: /^obj\.item\.weapon\.gun\.pistol(?:\.|$)/i,
  shotgun: /^obj\.item\.weapon\.gun\.shotgun(?:\.|$)/i,
  revolver: /^obj\.item\.weapon\.gun\.revolver(?:\.|$)/i,
  m41a: /^obj\.item\.weapon\.gun\.rifle\.m41a(?:\.|$)/i,
  m16: /^obj\.item\.weapon\.gun\.rifle\.m16(?:\.|$)/i,
  ak47: /^obj\.item\.weapon\.gun\.rifle\.ak47(?:\.|$)/i,
  smg: /^obj\.item\.weapon\.gun\.smg(?:\.(?!nailgun(?:\.|$))|$)/i,
  supply: /^obj\.item\.(?:stack\.(?:medical|sheet|sandbag|rods|cablecoil)|fuelcell|reagentcontainer\.blood|storage\.firstaid)(?:\.|$)/i,
  'health analyzer': /^obj\.item\.device\.healthanalyzer(?:\.|$)/i,
  defibrillator: /^obj\.item\.device\.defibrillator(?:\.(?!synthetic(?:\.|$))|$)/i,
  'blood pack': /^obj\.item\.reagentcontainer\.blood(?:\.|$)/i,
  'o negative blood': /^obj\.item\.reagentcontainer\.blood\.ominus(?:\.|$)/i,
  gauze: /^obj\.item\.stack\.medical\.bruisepack(?:\.|$)/i,
  'surgical line': /^obj\.item\.tool\.surgery\.surgicalline(?:\.|$)/i,
  'synth graft': /^obj\.item\.tool\.surgery\.synthgraft(?:\.|$)/i,
  'first aid': /^obj\.item\.storage\.(?:firstaid|pouch\.firstaid)(?:\.|$)/i,
  autoinjector: /^obj\.item\.reagentcontainer\.hypospray\.autoinjector(?:\.|$)/i,
  wirecutters: /^obj\.item\.tool\.wirecutters?(?:\.|$)/i,
  welder: /^obj\.item\.tool\.(?:welder|weldingtool)(?:\.|$)/i,
  apc: /^obj\.structure\.machinery\.power\.apc(?:\.|$)/i,
  'chem dispenser': /^obj\.structure\.machinery\.chemdispenser(?:\.(?!soda(?:\.|$))|$)/i,
  chemmaster: /^obj\.structure\.machinery\.chemmaster$/i,
  'vending machine': /^obj\.structure\.machinery\.(?:vending|cmvending)(?:\.|$)/i,
  'sandbag wall': /^obj\.structure\.barricade\.sandbags(?:\.|$)/i,
  elevator: /^(?:structure\.elevator\.|obj\.structure\.prop\.elevatordoor\.)/i,
  atm: /^obj\.structure\.machinery\.atm(?:\.|$)/i,
  armor: /^obj\.item\.clothing\.suit\.(?:armor|storage\.marine(?!\.light\.vest\.hybrisakelland))(?:\.|$)/i,
  nvg: /^obj\.item\.(?:device\.helmetvisor\.(?:nvg|nightvision)|clothing\.glasses\.night)(?:\.|$)/i,
  flashlight: /^obj\.item\.device\.flashlight(?:\.(?!flare(?:\.|$)|lamp(?:\.|$))|$)/i,
  'fuel tank': /^obj\.structure\.reagentdispensers\.tank\.fuel(?:\.(?!oxygen|custom)|$)/i,
  trench: /^(?:turf\.open\.trench|obj\.structure\.trench)(?:\.|$)/i,
  'frag grenade': /^obj\.item\.explosive\.grenade\.highexplosive\.m15(?:\.|$)/i,
  explosive: /^obj\.item\.explosive(?:\.|$)/i,
  food: /^obj\.item\.reagentcontainer\.food(?:\.(?!drinks(?:\.|$))|$)/i,
  'water bottle': /^obj\.item\.reagentcontainer\.food\.drinks\.cans\.waterbottle(?:\.|$)/i,
};

const medicineContainer = /^obj\.item\.reagentcontainer\.(?:pill|syringe|hypospray\.autoinjector)\./i;
const carryWeapon = /^obj\.item\.weapon\.(?!gun\.|shield\.|twohanded\.foldedmetalchair(?:\.|$))/i;
const objectDefinition = /^(?:obj|structure|turf)(?:\.[a-z0-9_-]+)+$/i;

export function normalizeMapSearch(value) {
  const text = value.trim().toLowerCase();
  if (isAdvancedSearch(text)) return text.replace(/\s*([:;,])\s*/g, '$1');
  if (objectDefinition.test(text)) return text;
  const amount = /^(?:\$\s*(\d+)|(\d+)\s+(?:space\s*cash|dollars?|credits?))$/.exec(text);
  if (amount) return `$${Number(amount[1] || amount[2])}`;
  const key = words(text).join(' ');
  return aliases.get(key) || words(text, false).join(' ');
}

function containsWords(name, query) {
  return ` ${name} `.includes(` ${query} `);
}

export function describeMapSearchCandidate(candidate) {
  const displayName = (candidate.cashRegister ? candidate.name : mapSearchDisplayName(candidate)) || '';
  return {
    def: candidate.def,
    name: words(displayName).join(' '),
    literalName: words(displayName, false).join(' '),
    prop: isSearchableMapProp(candidate),
    fixture: candidate.fixture,
    category: candidate.category,
    denomination: candidate.spacecashValue ?? spacecashDenomination(candidate.def),
    cashRegister: candidate.cashRegister,
  };
}

export function mapSearchDisplayName(candidate) {
  if (candidate.cashRegister) {
    const { minimumCount, maximumCount, minimumPlayers, referencePlayers } = candidate.cashRegister;
    const amount = Number.isFinite(minimumCount) && Number.isFinite(maximumCount)
      ? `random $${minimumCount.toLocaleString('en-US')}–$${maximumCount.toLocaleString('en-US')}`
      : 'random cash amount';
    const reference = referencePlayers
      ? ` (${referencePlayers}-player reference; scales with round-start population${minimumPlayers ? `; minimum ${minimumPlayers} players` : ''})` : '';
    return `${candidate.name || 'Cash register'} · ${amount}${reference}`;
  }
  if (candidate.name?.toLowerCase() !== 'pill') return candidate.name;
  const medicine = Object.keys(medicines).find((key) => medicines[key].ids.test(candidate.def));
  return medicine ? `${medicine} pill` : candidate.name;
}

export function isMapCashSearch(key, itemDef) {
  return itemDef ? itemDef === spacecashId || spacecashDenomination(itemDef) !== null : key === 'cash' || /^\$\d+$/.test(key);
}

function simpleMapSearch(key) {
  if (!key) return () => false;
  if (objectDefinition.test(key)) return ({ def }) => def.toLowerCase() === key;
  if (/^\$\d+$/.test(key)) return ({ denomination, category }) => category === 'cash' && denomination === Number(key.slice(1));
  if (key === 'cash') return ({ denomination, category, cashRegister }) =>
    (category === 'cash' && denomination !== null) || Boolean(cashRegister);
  if (key === 'item') return ({ category }) => category === 'items' || category === 'cash';
  if (key === 'weapon') return ({ def }) => realGun.test(def) || carryWeapon.test(def);
  if (key === 'medical') return ({ def, category }) => category === 'items'
    && (medical.test(def) || (medicineContainer.test(def) && Object.values(medicines).some(({ ids }) => ids.test(def))));
  if (key === 'c4') return ({ def }) => stockPlastic.test(def);
  if (key === 'riot charge') return ({ def }) => riotCharge.test(def);
  if (key === 'landing zone') return ({ def, name }) => /^obj\.dockingport\.stationary\.marinedropship\.lz\d+$/i.test(def)
    || (/\.lzsign\./i.test(def) && containsWords(name, key)) || name === 'landing zone semiotic';
  if (key === 'cash card') return ({ def }) => /^obj\.item\.spacecash\.ewallet(?:\.|$)/i.test(def);

  const medicine = Object.hasOwn(medicines, key) ? medicines[key] : undefined;
  if (medicine) return ({ def, name }) => medicineContainer.test(def) && (
    medicine.ids.test(def) || (medicine.labels.some((label) => containsWords(name, words(label).join(' ')))
      && (key !== 'dexalin' || !containsWords(name, 'dexalin plus'))));

  const modelMagazine = /^(m41a|m16|ak47) magazine$/.exec(key);
  if (modelMagazine) return ({ def, name }) => magazine.test(def) && containsWords(name, modelMagazine[1]);

  const family = Object.hasOwn(familySearches, key) ? familySearches[key] : undefined;
  if (key === 'ammo') return ({ def, name }) => family.test(def) && !/\b(?:empty|spent)\b/.test(name)
    && !/\.(?:empty|mre)(?:\.|$)/i.test(def);
  if (family) return ({ def }) => family.test(def);

  return null;
}

function rankName(term) {
  if (term.length < 2) return () => -1;
  const singular = words(term).join(' ');
  return ({ name = '', literalName = '' }) => {
    if (literalName === term || name === singular) return 2;
    if (containsWords(literalName, term) || containsWords(name, singular)) return 1;
    return literalName.includes(term) ? 0 : -1;
  };
}

export function isSearchableMapProp({ def, name, category }) {
  if (!name || category === 'items' || category === 'cash') return false;
  return /^(?:obj\.structure\.|structure\.elevator\.)/i.test(def)
    && !/^obj\.structure\.(?:blocker|roof|platformdecoration)(?:\.|$)|\.hidden(?:\.|$)/i.test(def);
}

function isAdvancedSearch(text) {
  return /[:,;]/.test(text) || /^-/.test(text);
}

const categoryFilters = {
  prop: ({ prop }) => prop,
  door: ({ fixture }) => fixture === 'door' || fixture === 'openDoor',
  window: ({ fixture }) => fixture === 'window',
  vegetation: ({ def }) => /^obj\.structure\.flora\./i.test(def),
};

export const mapSearchCategories = ['items', 'guns', 'weapons', 'rifles', 'pistols', 'shotguns', 'smgs',
  'ammo', 'magazines', 'tools', 'gear', 'medical', 'supplies', 'food', 'explosives', 'cash',
  'props', 'structures', 'doors', 'windows', 'vegetation'];

function categoryKey(value) {
  const name = words(value).join(' ');
  return name === 'structure' ? 'prop' : aliases.get(name) || name;
}

function categoryFilter(value) {
  const key = categoryKey(value);
  const prefix = words(value, false).join(' ');
  const exact = mapSearchCategories.some((name) => categoryKey(name) === key);
  const keys = exact ? [key] : [...new Set(mapSearchCategories
    .filter((name) => prefix && (name.startsWith(prefix) || categoryKey(name).startsWith(prefix)))
    .map(categoryKey))];
  if (!keys.length) throw new Error(`Unknown category “${value}”.`);

  const allowsProps = keys.some((name) => Object.hasOwn(categoryFilters, name));
  const filters = keys.map((name) => Object.hasOwn(categoryFilters, name) ? categoryFilters[name] : simpleMapSearch(name));
  return { matches: (candidate) => filters.some((filter) => filter(candidate)), allowsProps };
}

function parseAdvancedSearch(key) {
  const allowed = [];
  const required = [];
  let allowsProps = false;

  function parseClause(clause) {
    if (!clause) throw new Error('Add a condition between separators.');
    const [prefix, value] = clause.match(/^([a-z]+):(.*)$/i)?.slice(1) || ['n', clause];
    if (!value) throw new Error(`Add a value after “${prefix}:”.`);
    switch (prefix) {
      case 'b': {
        const conditions = value.split(';');
        if (conditions.length < 2) throw new Error('Separate the conditions after “b:” with a semicolon.');
        const compiled = conditions.map(parseTerm);
        return {
          allowsProps: compiled.some((term) => term.allowsProps),
          rank: (candidate) => {
            const ranks = compiled.map((term) => term.rank(candidate));
            return ranks.includes(-1) ? -1 : Math.max(...ranks);
          },
        };
      }
      case 'c': {
        const { matches, allowsProps } = categoryFilter(value);
        return { allowsProps, rank: (candidate) => matches(candidate) ? 0 : -1 };
      }
      case 'n': {
        if (value.includes(';') || value.includes(':')) throw new Error('Use “b:” to join conditions with a semicolon.');
        const term = words(value, false).join(' ');
        if (term.length < 2) throw new Error('Use at least two letters or digits for a name.');
        return { rank: rankName(term) };
      }
      default:
        throw new Error(`Unknown filter “${prefix}:”. Use “b:”, “c:”, or “n:”.`);
    }
  }

  function parseTerm(text) {
    const modifier = text.match(/^-+/)?.[0] || '';
    if (modifier.length > 2) throw new Error('Use one dash to exclude or two dashes to require a condition.');
    const clause = parseClause(text.slice(modifier.length).trim());
    if (modifier === '-') return { rank: (candidate) => clause.rank(candidate) < 0 ? 0 : -1 };
    return clause;
  }

  for (const clause of key.split(',')) {
    const term = parseTerm(clause.trim());
    if (term.allowsProps) allowsProps = true;
    (clause.trimStart().startsWith('-') ? required : allowed).push(term);
  }

  return {
    allowsProps,
    rank(candidate) {
      const must = required.map((term) => term.rank(candidate));
      if (must.includes(-1)) return -1;
      const match = Math.max(...allowed.map((term) => term.rank(candidate)), allowed.length ? -1 : 0);
      return match < 0 ? -1 : Math.max(match, ...must);
    },
  };
}

export function prepareMapSearch(key) {
  const noMatch = () => -1;
  if (!isAdvancedSearch(key)) {
    const matches = simpleMapSearch(key);
    const byName = rankName(key);
    return {
      allowsProps: false,
      rank(candidate) {
        if (candidate.prop && !(key === 'cash' && candidate.cashRegister)) return -1;
        if (!matches) return byName(candidate);
        return matches(candidate) ? Math.max(0, byName(candidate)) : -1;
      },
    };
  }
  try {
    const { allowsProps, rank } = parseAdvancedSearch(key);
    return { allowsProps, rank: (candidate) => candidate.prop && !allowsProps ? -1 : rank(candidate) };
  } catch (error) {
    return { allowsProps: false, rank: noMatch, error: error.message };
  }
}
