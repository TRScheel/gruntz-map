<template>
  <main class="comparison-page">
    <header class="comparison-heading">
      <h1>{{ title }}</h1>
      <p>{{ loadoutComparison ? `Compare every item that fits the ${loadoutSlot?.label.toLowerCase()} slot, then choose one to return to your loadout.` : equipment ? 'Compare protection, insulation, storage, and movement penalties by equipment slot.' : 'Compare firearm handling and melee stats by weapon type.' }}</p>
      <a v-if="equipment && !loadoutComparison" class="armor-guide-callout" href="/equipment/armor">Armor Explainer: how protection and penetration work <q-icon name="arrow_forward" aria-hidden="true" /></a>
    </header>
    <p v-if="loading" role="status">Loading {{ title.toLowerCase() }}…</p>
    <p v-else-if="loadError" role="alert">The comparison data could not load. Refresh to try again.</p>
    <template v-else-if="group">
      <div v-if="!loadoutComparison" class="comparison-groups" role="group" :aria-label="equipment ? 'Equipment slot' : 'Weapon type'">
        <q-btn v-for="option in groups" :key="option.id" :label="option.label" :aria-pressed="selectedGroup === option.id"
          :color="selectedGroup === option.id ? 'positive' : 'dark'" dense no-caps unelevated @click="selectedGroup = option.id" />
      </div>
      <div ref="comparisonToolbar" class="comparison-toolbar">
        <h2 id="comparison-table-title">{{ group.label }}</h2>
        <div class="comparison-toolbar-actions">
          <q-btn v-if="selectedRows.length" :label="`Compare selected (${selectedRows.length})`" color="positive" dense no-caps unelevated
            @click="showComparison" />
          <q-btn v-if="activeFilters.length || peerItem || sourceFilters.length" label="Clear filters" flat dense no-caps @click="clearFilters" />
        </div>
      </div>
      <fieldset v-if="loadoutComparison" class="loadout-source-filters">
        <legend>Filter by where you can get it</legend>
        <div class="loadout-source-filter-options">
          <q-checkbox v-for="source in loadoutSources" :key="source.kind" v-model="sourceFilters" :val="source.kind"
            :label="`${source.label} (${sourceCounts[source.kind] || 0})`" color="positive" />
        </div>
        <p>Showing items available from any selected source. Clear all four to show every item that fits this slot. “Found” means {{ loadoutMapName || 'any map' }}.</p>
      </fieldset>
      <div v-if="mobile" class="comparison-mobile-controls">
        <q-expansion-item v-model="filtersOpen" label="Filters" icon="filter_list" :caption="activeFilters.length ? `${activeFilters.length} active` : undefined"
          class="comparison-mobile-filters" dense>
          <div class="comparison-filter-fields">
            <label v-for="column in columns" :key="column.name">
              {{ column.label }}
              <input v-model="columnFilters[column.name]" :aria-label="`Filter by ${column.label}`"
                :inputmode="column.numeric ? 'decimal' : 'text'" :placeholder="column.unit || 'Filter'" autocomplete="off" @input="peerItem = null" />
            </label>
          </div>
        </q-expansion-item>
        <div class="comparison-mobile-sort">
          <label for="comparison-sort-field">Sort by</label>
          <select id="comparison-sort-field" v-model="pagination.sortBy" @change="pagination.page = 1">
            <option v-for="column in columns" :key="column.name" :value="column.name">{{ column.label }}</option>
          </select>
          <q-btn :icon="pagination.descending ? 'arrow_downward' : 'arrow_upward'"
            :aria-label="pagination.descending ? 'Sort ascending' : 'Sort descending'" flat dense
            @click="pagination.descending = !pagination.descending; pagination.page = 1" />
        </div>
      </div>
      <q-table v-model:pagination="pagination" v-model:selected="selectedRows" :columns="columns" :rows="rows" :rows-per-page-options="[25, 50, 100]"
        selection="multiple" :grid="mobile" :sort-method="sortComparison" row-key="slug" dark flat bordered binary-state-sort
        aria-labelledby="comparison-table-title" class="comparison-table"
        no-data-label="No items match this filter.">
        <template #header="header">
          <q-tr :props="header">
            <q-th class="q-table--col-auto-width comparison-select-header">Compare</q-th>
            <q-th v-for="column in header.cols" :key="column.name" :props="header">{{ column.label }}</q-th>
          </q-tr>
          <tr class="comparison-filters">
            <td class="q-table--col-auto-width" aria-hidden="true"></td>
            <td v-for="column in header.cols" :key="column.name">
              <input v-model="columnFilters[column.name]" :aria-label="`Filter by ${column.label}`"
                :inputmode="column.numeric ? 'decimal' : 'text'" :placeholder="column.unit || 'Filter'" autocomplete="off" @input="peerItem = null" />
            </td>
          </tr>
        </template>
        <template #body-cell-name="cell">
          <q-td :props="cell" class="comparison-name">
            <a :href="`/item/${cell.row.slug}`" :title="cell.row.slug" @click="saveView">{{ cell.value }}</a>
            <small v-if="!peerItem && peerCount(cell.row)">
              <button type="button" class="comparison-peers" @click="showPeers(cell.row)">{{ peerLabel(cell.row) }}</button>
            </small>
            <small v-else-if="peerItem || duplicateNames.has(cell.value)">{{ cell.row.slug }}</small>
            <a v-if="loadoutComparison" class="loadout-item-choice" :href="loadoutReturnUrl(cell.row)">Choose for {{ loadoutSlot.label }}</a>
          </q-td>
        </template>
        <template #item="{ row }">
          <div class="col-12 col-sm-6 q-pa-xs">
            <article class="comparison-card">
              <q-checkbox :model-value="isSelected(row)" :aria-label="`Select ${row.name} to compare`" color="positive"
                @update:model-value="toggleSelected(row, $event)" />
              <div class="comparison-name">
                <h3><a :href="`/item/${row.slug}`" @click="saveView">{{ row.name }}</a></h3>
                <small v-if="!peerItem && peerCount(row)">
                  <button type="button" class="comparison-peers" @click="showPeers(row)">{{ peerLabel(row) }}</button>
                </small>
                <small v-else-if="peerItem || duplicateNames.has(row.name)">{{ row.slug }}</small>
                <a v-if="loadoutComparison" class="loadout-item-choice" :href="loadoutReturnUrl(row)">Choose for {{ loadoutSlot.label }}</a>
              </div>
              <dl class="comparison-card-stats">
                <div v-for="column in columns.slice(1).filter(({ name }) => hasValue(row[name]))" :key="column.name">
                  <dt>{{ column.label }}</dt>
                  <dd>{{ column.format(row[column.name], row) }}</dd>
                </div>
              </dl>
            </article>
          </div>
        </template>
      </q-table>
      <section v-if="selectedRows.length" ref="comparisonResults" class="comparison-results" aria-labelledby="comparison-results-title">
        <div class="comparison-results-heading">
          <div>
            <h2 id="comparison-results-title">Side-by-side comparison</h2>
            <p>Every listed stat is shown for each item; a dash marks a stat the item does not have. Green and red mark the best and worst comparable values. Missing multipliers are treated as neutral 1× for comparison.</p>
          </div>
          <div class="comparison-legend" aria-label="Comparison colors">
            <span class="comparison-best">Better</span>
            <span class="comparison-worst">Worse</span>
          </div>
        </div>
        <div class="comparison-results-scroll" role="region" aria-label="Selected item comparison" tabindex="0">
          <table class="comparison-results-table">
            <thead>
              <tr>
                <th scope="col">Stat</th>
                <th v-for="item in selectedRows" :key="item.slug" scope="col">
                  <div class="comparison-item-heading">
                    <a :href="`/item/${item.slug}`" @click="saveView">{{ item.name }}</a>
                    <button type="button" class="comparison-remove" :aria-label="`Remove ${item.name} from comparison`"
                      @click="toggleSelected(item, false)">Remove</button>
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="column in comparisonColumns" :key="column.name">
                <th scope="row">{{ column.label }}</th>
                <td v-for="item in selectedRows" :key="item.slug">
                  <span :class="statComparisonClass(item, column)">{{ hasValue(item[column.name]) ? column.format(item[column.name], item) : '—' }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      <p class="comparison-note">
        <template v-if="!mobile">A dash marks a value that the definition does not specify.</template>
        <template v-if="equipment">Storage space and storage slots are separate limits.</template>
        <template v-else-if="loadoutComparison">Only items that fit this slot are listed. Dashes mean the game data has no value for that stat.</template>
        <template v-else>
          {{ damageRateNote }} {{ damageLimitNote }}
          <template v-if="group.id !== 'Melee'">Ranged estimates use compatible ammunition. Capacity uses the declared feed or magazine size.</template>
        </template>
      </p>
    </template>
    <p v-else role="status">No comparison entries were found in the game data.</p>
  </main>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue';
import { useQuasar } from 'quasar';
import { damageLimitNote, damagePerSecond, damageRateNote, formatDamage } from './weapon-damage.js';
import { loadoutSlots } from './loadout-slots.js';
import { loadoutSourceOptions } from './loadout-sources.js';

const props = defineProps({
  kind: { type: String, required: true }, loadoutSlot: { type: String, default: '' },
  loadoutMapId: { type: String, default: '' }, loadoutMapName: { type: String, default: '' },
});
const savedView = window.history.state?.comparisonView;
const $q = useQuasar();
const mobile = computed(() => $q.screen.width <= 760);
const equipment = computed(() => props.kind === 'equipment');
const loadoutComparison = computed(() => props.kind === 'loadout' && Boolean(loadoutSlot.value));
const loadoutSlot = computed(() => loadoutSlots.find(({ id }) => id === props.loadoutSlot));
const loadoutMapName = computed(() => props.loadoutMapName || 'any map');
const loadoutSources = computed(() => [
  { kind: 'map', label: `Found on ${loadoutMapName.value}` },
  { kind: 'craft', label: 'Craftable' },
  { kind: 'atm', label: 'ATM' },
  { kind: 'qm', label: 'QM' },
]);
const sourceFilters = ref([]);
const title = computed(() => loadoutComparison.value ? `Compare ${loadoutSlot.value.label}` : equipment.value ? 'Equipment' : 'Weapons');
const groups = shallowRef([]);
const selectedGroup = ref('');
const columnFilters = ref({});
const filtersOpen = ref(savedView?.filtersOpen ?? false);
const comparisonToolbar = ref(null);
const peerItem = shallowRef(null);
const selectedRows = ref([]);
const comparisonResults = ref(null);
const pagination = ref({ sortBy: 'name', descending: false, page: 1, rowsPerPage: 25 });
const loading = ref(true);
const loadError = ref(false);
const group = computed(() => groups.value.find(({ id }) => id === selectedGroup.value));
const sourceCounts = computed(() => Object.fromEntries(loadoutSources.value.map(({ kind }) => [
  kind, (group.value?.rows || []).filter((row) => row.sourceKinds?.includes(kind)).length,
])));
function loadoutReturnUrl(row) {
  const query = new URLSearchParams({ compareSlot: props.loadoutSlot, compareSlug: row.slug });
  return `/loadout?${query}`;
}
function saveView() {
  const comparisonView = {
    group: selectedGroup.value, filters: { ...columnFilters.value }, peerSlug: peerItem.value?.slug,
    pagination: { ...pagination.value }, filtersOpen: filtersOpen.value,
  };
  window.history.replaceState({ ...window.history.state, comparisonView }, '');
}

function clearFilters() {
  columnFilters.value = {};
  peerItem.value = null;
  sourceFilters.value = [];
}
function isSelected(row) {
  return selectedRows.value.some(({ slug }) => slug === row.slug);
}
function toggleSelected(row, selected) {
  selectedRows.value = selected
    ? [...selectedRows.value.filter(({ slug }) => slug !== row.slug), row]
    : selectedRows.value.filter(({ slug }) => slug !== row.slug);
}
async function showComparison() {
  await nextTick();
  comparisonResults.value?.scrollIntoView({ block: 'start', behavior: 'smooth' });
}
function showPeers(row) {
  peerItem.value = row;
  columnFilters.value = Object.fromEntries(columns.value
    .filter(({ name }) => name !== 'name' && hasValue(row[name]))
    .map(({ name, format }) => [name, format(row[name], row)]));
  pagination.value = { ...pagination.value, page: 1 };
  nextTick(() => comparisonToolbar.value?.scrollIntoView({ block: 'start' }));
}
const duplicateNames = computed(() => {
  const seen = new Set(), duplicates = new Set();
  for (const { name } of group.value?.rows || []) {
    if (seen.has(name)) duplicates.add(name);
    seen.add(name);
  }
  return duplicates;
});

const hasValue = (value) => value != null && value !== '';
const format = (value, unit) => hasValue(value) ? `${value}${unit}` : '—';
const sizes = ['Tiny', 'Small', 'Medium', 'Large', 'Huge'];
function sortComparison(data, field, descending) {
  const direction = descending ? -1 : 1;
  return data.sort((left, right) => {
    const a = left[field], b = right[field];
    const aMissing = !hasValue(a), bMissing = !hasValue(b);
    if (aMissing || bMissing) return Number(aMissing) - Number(bMissing);
    if (typeof a === 'number' && typeof b === 'number') return (a - b) * direction;
    if ((field === 'size' || field === 'maxSize') && sizes.includes(a) && sizes.includes(b)) {
      return (sizes.indexOf(a) - sizes.indexOf(b)) * direction;
    }
    return String(a).localeCompare(String(b), undefined, { numeric: true }) * direction;
  });
}
const equipmentColumns = [
  ['size', 'Size'], ['covers', 'Coverage'],
  ['insulationCovers', 'Insulation coverage'], ['warmth', 'Warmth (°C)', '°C', true], ['windproof', 'Wind protection', '%', true],
  ['bullet', 'Bullet', '%', true], ['melee', 'Melee', '%', true], ['blast', 'Blast', '%', true],
  ['fire', 'Fire', '%', true], ['radiation', 'Radiation', '%', true],
  ['storage', 'Storage slots', '', true], ['space', 'Storage space', '', true],
  ['maxSize', 'Max item size'], ['accepts', 'Storage accepts'], ['accessory', 'Accessory type'],
  ['move', 'Move penalty (ticks)', '', true],
];
const weaponColumns = [
  ['slots', 'Equip slots'], ['size', 'Size'], ['feed', 'Feed'], ['caliber', 'Caliber'], ['capacity', 'Capacity', '', true],
  ['modes', 'Fire modes'], ['shotDelay', 'Shot delay (ticks)', '', true], ['burst', 'Burst size', '', true],
  ['rangedDamage', 'Ranged damage'], ['damage', 'Damage multiplier', '×', true], ['accuracy', 'Accuracy multiplier', '×', true],
  ['scatter', 'Scatter', '', true], ['wieldDelay', 'Wield delay (ticks)', '', true],
  ['flameRange', 'Flame range (tiles)', '', true], ['melee', 'Melee force', '', true],
  ['attackDelay', 'Attack delay (ticks)', '', true], ['throwRange', 'Throw range (tiles)', '', true],
  ['throwDamage', 'Throw damage', '', true],
];
const loadoutColumns = [
  ['size', 'Size'], ['slots', 'Other slots'], ['covers', 'Armor coverage'],
  ['bulletProtection', 'Bullet protection', '%', true, 'higher'],
  ['meleeProtection', 'Melee protection', '%', true, 'higher'],
  ['blastProtection', 'Blast protection', '%', true, 'higher'],
  ['fireProtection', 'Fire protection', '%', true, 'higher'],
  ['radiationProtection', 'Radiation protection', '%', true, 'higher'],
  ['insulationCovers', 'Insulation coverage'],
  ['warmth', 'Warmth (°C)', '°C', true, 'higher'], ['windproof', 'Wind protection', '%', true, 'higher'],
  ['storageSlots', 'Storage slots', '', true, 'higher'], ['storageSpace', 'Storage space', '', true, 'higher'],
  ['maxItemSize', 'Max item size'], ['storageAccepts', 'Storage accepts'],
  ['move', 'Move penalty (ticks)', '', true, 'lower'], ['wieldPenalty', 'Wield penalty', '', true, 'lower'],
  ['feed', 'Feed'], ['caliber', 'Caliber'], ['capacity', 'Capacity', '', true, 'higher'],
  ['modes', 'Fire modes'], ['shotDelay', 'Shot delay (ticks)', '', true, 'lower'],
  ['burst', 'Burst size', '', true, 'higher'], ['rangedDamage', 'Ranged damage', '', false, 'higher'],
  ['damage', 'Damage multiplier', '×', true, 'higher'], ['accuracy', 'Accuracy multiplier', '×', true, 'higher'],
  ['scatter', 'Scatter', '', true, 'lower'], ['wieldDelay', 'Wield delay (ticks)', '', true, 'lower'],
  ['flameRange', 'Flame range (tiles)', '', true, 'higher'],
  ['meleeDamage', 'Melee damage'], ['attackDelay', 'Attack delay (ticks)', '', true, 'lower'],
  ['throwRange', 'Throw range (tiles)', '', true, 'higher'], ['throwDamage', 'Throw damage', '', true, 'higher'],
];
const columns = computed(() => [
  { name: 'name', field: 'name', label: loadoutComparison.value ? 'Item' : equipment.value ? 'Equipment' : 'Weapon', sortable: true, align: 'left' },
  ...(loadoutComparison.value ? loadoutColumns : equipment.value ? equipmentColumns : weaponColumns)
    .filter(([name]) => group.value?.rows.some((row) => hasValue(row[name])))
    .map(([name, label, unit = '', numeric = false, direction]) => ({
      name, field: name, label, unit, numeric, sortable: true, align: numeric ? 'right' : 'left',
      format: (loadoutComparison.value && name === 'meleeDamage') || (!equipment.value && !loadoutComparison.value && name === 'melee')
        ? (value, row) => formatDamage(value, damagePerSecond(value, row.attackDelay))
        : (value) => format(value, unit),
      comparison: loadoutComparison.value ? direction : comparisonDirection(name),
      comparisonDefault: !equipment.value && !loadoutComparison.value && ['damage', 'accuracy'].includes(name) ? 1 : null,
      classes: name === 'accepts' ? 'comparison-wrap' : undefined,
    })),
]);

function comparisonDirection(name) {
  if (loadoutComparison.value) return null;
  const higherIsBetter = equipment.value
    ? ['bullet', 'melee', 'blast', 'fire', 'radiation', 'storage', 'space', 'warmth', 'windproof']
    : ['capacity', 'burst', 'rangedDamage', 'damage', 'accuracy', 'flameRange', 'melee', 'throwRange', 'throwDamage'];
  const lowerIsBetter = equipment.value ? ['move'] : ['shotDelay', 'scatter', 'wieldDelay', 'attackDelay'];
  if (higherIsBetter.includes(name)) return 'higher';
  if (lowerIsBetter.includes(name)) return 'lower';
  return null;
}

const comparisonColumns = computed(() => columns.value.slice(1));
function scalarValue(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string') return null;
  const match = value.match(/^\s*(-?(?:\d+(?:\.\d+)?|\.\d+))(?:\s*\([^)]*\))?\s*(?:%|×|x|tiles?)?\s*$/i);
  return match ? Number(match[1]) : null;
}
function rangeAverage(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const numbers = String(value ?? '').match(/-?(?:\d+(?:\.\d+)?|\.\d+)/g)?.map(Number);
  return numbers?.length ? numbers.reduce((total, number) => total + number, 0) / numbers.length : null;
}
function comparableValue(item, column) {
  const value = item[column.name];
  if (!hasValue(value) && column.comparisonDefault != null) return { primary: column.comparisonDefault, secondary: 0 };
  if (column.name === 'meleeDamage') {
    const raw = rangeAverage(value);
    if (raw == null) return null;
    const rate = damagePerSecond(raw, item.attackDelay);
    return rate == null ? { primary: raw, secondary: 0 } : { primary: rate, secondary: raw };
  }
  if (['rangedDamage', 'melee', 'meleeDamage'].includes(column.name)) {
    // Damage is displayed as raw damage (DPS). Rank by average DPS, then use
    // average raw damage to break ties; if DPS is absent, rank by raw damage.
    const [rawText, rateText] = String(value ?? '').split(/\s+\(/);
    const raw = rangeAverage(rawText);
    const rate = rangeAverage(rateText?.replace(/\)$/, ''));
    if (raw == null) return null;
    return rate == null ? { primary: raw, secondary: 0 } : { primary: rate, secondary: raw };
  }
  const number = scalarValue(value);
  return number == null ? null : { primary: number, secondary: 0 };
}
function compareValues(left, right, direction) {
  const sign = direction === 'higher' ? 1 : -1;
  return (left.primary - right.primary) * sign || (left.secondary - right.secondary) * sign;
}
function statComparison(item, column) {
  if (!column.comparison || selectedRows.value.length < 2) return '';
  const current = comparableValue(item, column);
  const values = selectedRows.value.map((row) => comparableValue(row, column));
  if (current == null || values.some((value) => value == null)) return '';
  const best = values.reduce((result, value) => compareValues(value, result, column.comparison) > 0 ? value : result);
  const worst = values.reduce((result, value) => compareValues(value, result, column.comparison) < 0 ? value : result);
  if (compareValues(best, worst, column.comparison) === 0) return '';
  if (compareValues(current, best, column.comparison) === 0) return 'best';
  if (compareValues(current, worst, column.comparison) === 0) return 'worst';
  return '';
}
function statComparisonClass(item, column) {
  const status = statComparison(item, column);
  return status ? `comparison-stat-${status}` : '';
}
function statComparisonLabel(item, column) {
  const status = statComparison(item, column);
  return status ? `${status === 'best' ? 'Better' : 'Worse'} value: ${column.format(item[column.name], item)}`
    : column.format(item[column.name], item);
}

const statKey = (row) => JSON.stringify(columns.value.slice(1).map(({ name }) =>
  hasValue(row[name]) ? row[name] : null));
const itemNameKey = (row) => row.name.toLowerCase();
const peersByStats = computed(() => {
  const matches = new Map();
  for (const row of group.value?.rows || []) {
    const key = statKey(row);
    if (!matches.has(key)) matches.set(key, new Map());
    const items = matches.get(key);
    const name = itemNameKey(row);
    if (!items.has(name)) items.set(name, row);
  }
  return matches;
});
const peerCount = (row) => peersByStats.value.get(statKey(row)).size - 1;
function peerLabel(row) {
  const count = peerCount(row);
  return count === 1 ? '1 other item with these stats' : `${count} other items with these stats`;
}

const activeFilters = computed(() => columns.value
  .map((column) => ({ column, term: columnFilters.value[column.name]?.trim().toLowerCase() }))
  .filter(({ term }) => term));

function matchesColumn(row, { column, term }) {
  const value = row[column.name];
  if (!hasValue(value)) return false;
  if (column.numeric) {
    if (term.includes('(') && column.format(value, row).toLowerCase() === term) return true;
    const input = column.unit === '×' ? term.replace(/\s*[×x]$/, '') : column.unit === '%' ? term.replace(/\s*%$/, '') : term;
    const values = String(value).split(',').map(Number);
    return input.split(',').map((part) => part.trim()).every((part) =>
      /^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(part) && values.includes(Number(part)));
  }
  const text = column.name === 'name'
    ? [value, row.slug, ...(row.variantSlugs || [])].join(' ').toLowerCase()
    : String(value).toLowerCase();
  return term.split(/\s+/).every((word) => text.includes(word));
}

const rows = computed(() => {
  if (peerItem.value) {
    const selected = peerItem.value;
    const peers = peersByStats.value.get(statKey(selected));
    return [...peers.values()].map((row) => itemNameKey(row) === itemNameKey(selected) ? selected : row);
  }
  return (group.value?.rows || []).filter((row) =>
    (!sourceFilters.value.length || sourceFilters.value.some((kind) => row.sourceKinds?.includes(kind)))
      && activeFilters.value.every((filter) => matchesColumn(row, filter)));
});

watch(selectedGroup, () => {
  clearFilters();
  selectedRows.value = [];
  pagination.value = { ...pagination.value, sortBy: 'name', descending: false, page: 1 };
});
watch(activeFilters, () => { pagination.value = { ...pagination.value, page: 1 }; });

onMounted(async () => {
  document.title = `${title.value} | Gruntz Mapper`;
  try {
    if (loadoutComparison.value) {
      const responses = await Promise.all(['/api/loadout.json', '/api/equipment.json', '/api/weapons.json', '/api/loadout-sources.json'].map((url) => fetch(url)));
      if (responses.some((response) => !response.ok)) throw new Error('Loadout comparison data is unavailable');
      const [items, equipmentGroups, weaponGroups, sourcing] = await Promise.all(responses.map((response) => response.json()));
      const indexGroup = (groups, id) => new Map((groups.find((entry) => entry.id === id)?.rows || []).flatMap((row) =>
        (row.variantSlugs?.length ? row.variantSlugs : [row.slug]).map((slug) => [slug, row])));
      const equipmentBySlug = indexGroup(equipmentGroups, loadoutSlot.value.fits);
      const weaponBySlug = new Map(weaponGroups.flatMap(({ rows }) => rows.flatMap((row) =>
        (row.variantSlugs?.length ? row.variantSlugs : [row.slug]).map((slug) => [slug, row]))));
      const fit = loadoutSlot.value.fits;
      const movementSlot = loadoutSlot.value.gameSlot || fit;
      const rows = items.filter((item) => item.slots?.includes(fit)).map((item) => {
        const armorRow = equipmentBySlug.get(item.slug);
        const weaponRow = weaponBySlug.get(item.slug);
        const movement = item.movement?.[movementSlot] || item.movement?.[fit] || {};
        const armor = item.armor || {};
        return {
          slug: item.slug, variantSlugs: [item.slug], name: item.name, size: item.size,
          sourceKinds: [...new Set(loadoutSourceOptions(item, sourcing, props.loadoutMapId, new Map()).map(({ kind }) => kind))],
          slots: (item.slots || []).filter((slot) => slot !== fit && slot !== 'Hand').join(', '),
          covers: armor.covers?.join(', ') || armorRow?.covers,
          bulletProtection: armor.bullet ?? armorRow?.bullet,
          meleeProtection: armor.melee ?? armorRow?.melee,
          blastProtection: armor.blast ?? armorRow?.blast,
          fireProtection: armor.fire ?? armorRow?.fire,
          radiationProtection: armor.radiation ?? armorRow?.radiation,
          warmth: item.insulation?.warmth ?? armorRow?.warmth,
          windproof: item.insulation?.windproof ?? armorRow?.windproof,
          insulationCovers: item.insulation?.covers?.join(', ') || armorRow?.insulationCovers,
          storageSlots: item.storage?.slots ?? armorRow?.storage,
          storageSpace: item.storage?.space ?? armorRow?.space,
          maxItemSize: item.storage?.maxSize || armorRow?.maxSize,
          storageAccepts: item.storage?.holds?.map((id) => id.replace(/^Obj\.Item\./, '')).join(', ') || armorRow?.accepts,
          move: movement.penalty ?? armorRow?.move,
          wieldPenalty: item.wieldPenalty,
          feed: weaponRow?.feed, caliber: weaponRow?.caliber, capacity: weaponRow?.capacity,
          modes: weaponRow?.modes, shotDelay: weaponRow?.shotDelay, burst: weaponRow?.burst,
          rangedDamage: weaponRow?.rangedDamage,
          damage: weaponRow?.damage ?? item.ranged?.multiplier,
          accuracy: weaponRow?.accuracy, scatter: weaponRow?.scatter,
          wieldDelay: weaponRow?.wieldDelay, flameRange: weaponRow?.flameRange ?? item.ranged?.flameRange,
          meleeDamage: item.meleeForce, attackDelay: item.swingTicks ?? weaponRow?.attackDelay,
          throwRange: weaponRow?.throwRange, throwDamage: item.throwDamage ?? weaponRow?.throwDamage,
        };
      });
      groups.value = rows.length ? [{ id: loadoutSlot.value.id, label: loadoutSlot.value.label, rows }] : [];
      selectedGroup.value = loadoutSlot.value.id;
    } else {
      const response = await fetch(`/api/${props.kind}.json`);
      if (!response.ok) throw new Error('Comparison data is unavailable');
      groups.value = await response.json();
      const defaultGroup = equipment.value ? 'Suit' : 'Rifles';
      selectedGroup.value = groups.value.find(({ id }) => id === savedView?.group)?.id
        || groups.value.find(({ id }) => id === defaultGroup)?.id || groups.value[0]?.id || '';
    }
    if (savedView?.group === selectedGroup.value) {
      await nextTick();
      columnFilters.value = savedView.filters;
      peerItem.value = group.value.rows.find(({ slug }) => slug === savedView.peerSlug) || null;
      await nextTick();
      pagination.value = savedView.pagination;
    }
  } catch {
    loadError.value = true;
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped>
.comparison-page { width:min(100%, 1440px); margin-inline:auto; }
.comparison-heading h1 { margin:0 0 var(--space-2); font-size:clamp(26px,5vw,40px); font-weight:750; line-height:1.1; }
.comparison-heading p,.comparison-note { color:var(--color-text-soft); font-size:13px; }
.armor-guide-callout { display:inline-flex; align-items:center; gap:var(--space-1); margin-top:var(--space-1); padding:var(--space-2) var(--space-3); border:1px solid var(--color-border-control); border-radius:var(--radius-control); color:var(--color-positive-outline); background:var(--color-surface-control); font-size:13px; font-weight:650; text-decoration:none; }
.armor-guide-callout:hover { border-color:var(--color-positive-outline); }
.comparison-groups { display:flex; flex-wrap:wrap; gap:var(--space-2); margin-block:var(--space-4); }
.comparison-groups .q-btn { min-height:var(--height-control-dense); padding-inline:var(--space-field); }
.comparison-toolbar { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:var(--space-2); margin-block:var(--space-4) var(--space-2); scroll-margin-top:64px; }
.comparison-toolbar h2 { margin:0; font-size:20px; font-weight:700; line-height:1.3; }
.comparison-toolbar-actions { display:flex; flex-wrap:wrap; align-items:center; gap:var(--space-2); }
.loadout-source-filters { margin:0 0 var(--space-3); padding:var(--space-2) var(--space-3); border:1px solid var(--color-border-control); border-radius:var(--radius-card); background:var(--color-surface-panel); }
.loadout-source-filters legend { padding-inline:var(--space-1); color:var(--color-text-primary); font-size:14px; font-weight:700; }
.loadout-source-filter-options { display:flex; flex-wrap:wrap; gap:var(--space-1) var(--space-3); }
.loadout-source-filters p { margin:var(--space-1) 0 0; color:var(--color-text-soft); font-size:12px; }
.comparison-table { border-color:var(--color-border-control); background:var(--color-surface-panel); }
.comparison-table :deep(.q-table th) { color:var(--color-text-primary); background:var(--color-surface-control); font-size:12px; font-weight:700; }
.comparison-table :deep(.q-table td) { font-variant-numeric:tabular-nums; }
.comparison-table :deep(.q-table th:first-child),.comparison-table :deep(.q-table td:first-child) { position:sticky; z-index:1; left:0; border-right:1px solid var(--color-border-subtle); }
.comparison-table :deep(.q-table td:first-child) { background:var(--color-surface-panel); }
.comparison-filters { background:var(--color-surface-control); }
.comparison-table :deep(.comparison-filters td) { padding:var(--space-1) var(--space-2); }
.comparison-table :deep(.comparison-filters td:first-child) { background:var(--color-surface-control); }
.comparison-filters input,.comparison-filter-fields input,.comparison-mobile-sort select { width:100%; min-width:64px; min-height:var(--height-control-dense); padding-inline:var(--space-control); border:1px solid var(--color-border-control); border-radius:var(--radius-control); color:var(--color-text-primary); background:var(--color-surface-panel); }
.comparison-filters input::placeholder,.comparison-filter-fields input::placeholder { color:var(--color-text-muted); }
.comparison-filters input:focus-visible,.comparison-filter-fields input:focus-visible,.comparison-mobile-sort select:focus-visible { outline:2px solid var(--color-positive-outline); outline-offset:-2px; }
.comparison-table :deep(.q-table td.comparison-wrap) { max-width:240px; white-space:normal; overflow-wrap:anywhere; }
.comparison-table :deep(.q-table td.comparison-name) { min-width:144px; max-width:250px; white-space:normal; }
.comparison-name a { color:var(--color-positive-outline); font-weight:650; text-underline-offset:.18em; }
.comparison-name .loadout-item-choice { display:inline-block; margin-top:var(--space-2); padding:var(--space-1) var(--space-2); border:1px solid var(--color-positive-outline); border-radius:var(--radius-control); color:var(--color-positive-outline); font-size:12px; text-decoration:none; }
.comparison-name .loadout-item-choice:hover { background:var(--color-surface-control); }
.comparison-name small { display:block; margin-top:var(--space-1); color:var(--color-text-soft); overflow-wrap:anywhere; }
.comparison-peers { padding:0; border:0; color:var(--color-positive-outline); background:transparent; font:inherit; text-align:left; text-decoration:underline; text-underline-offset:.18em; cursor:pointer; }
.comparison-note { margin-block:var(--space-3); }
.comparison-note:empty { display:none; }
.comparison-mobile-controls { display:grid; gap:var(--space-2); margin-bottom:var(--space-2); }
.comparison-mobile-filters { border:1px solid var(--color-border-control); border-radius:var(--radius-control); background:var(--color-surface-panel); }
.comparison-filter-fields { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:var(--space-2); padding:var(--space-2); }
.comparison-filter-fields label { display:grid; gap:var(--space-1); color:var(--color-text-soft); font-size:12px; }
.comparison-mobile-sort { display:grid; grid-template-columns:max-content minmax(0, 1fr) auto; align-items:center; gap:var(--space-2); color:var(--color-text-soft); }
.comparison-mobile-sort select { color-scheme:dark; }
.comparison-card { height:100%; padding:var(--space-3); border:1px solid var(--color-border-subtle); border-radius:var(--radius-card); background:var(--color-surface-panel); }
.comparison-card :deep(.q-checkbox) { float:right; }
.comparison-card h3 { margin:0; font-size:16px; line-height:1.3; overflow-wrap:anywhere; }
.comparison-card-stats { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:var(--space-2) var(--space-3); margin:var(--space-2) 0 0; }
.comparison-card-stats div { min-width:0; }
.comparison-card-stats dt { color:var(--color-text-soft); font-size:12px; }
.comparison-card-stats dd { margin:0; font-weight:600; font-variant-numeric:tabular-nums; overflow-wrap:anywhere; }
.comparison-card-stats:empty { display:none; }
.comparison-results { margin-block:var(--space-5); scroll-margin-top:var(--space-4); }
.comparison-results-heading { display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:var(--space-3); margin-bottom:var(--space-3); }
.comparison-results-heading h2 { margin:0; font-size:21px; }
.comparison-results-heading p { max-width:760px; margin:var(--space-1) 0 0; color:var(--color-text-soft); font-size:13px; }
.comparison-legend { display:flex; gap:var(--space-2); font-size:12px; font-weight:700; }
.comparison-legend span { padding:var(--space-1) var(--space-2); border-radius:var(--radius-control); }
.comparison-results-scroll { width:fit-content; max-width:100%; overflow:auto; border:1px solid var(--color-border-control); border-radius:var(--radius-card); background:var(--color-surface-panel); }
.comparison-results-table { width:max-content; border-collapse:collapse; }
.comparison-results-table th,.comparison-results-table td { min-width:150px; padding:var(--space-2) var(--space-3); border-right:1px solid var(--color-border-subtle); border-bottom:1px solid var(--color-border-subtle); text-align:left; vertical-align:middle; }
.comparison-results-table th:first-child { min-width:132px; }
.comparison-results-table th:last-child,.comparison-results-table td:last-child { border-right:0; }
.comparison-results-table tbody tr:last-child th,.comparison-results-table tbody tr:last-child td { border-bottom:0; }
.comparison-results-table thead th { background:var(--color-surface-control); color:var(--color-text-primary); font-size:13px; font-weight:700; }
.comparison-results-table tbody th { color:var(--color-text-soft); font-size:12px; font-weight:600; }
.comparison-results-table td { font-variant-numeric:tabular-nums; white-space:nowrap; }
.comparison-item-heading { display:flex; align-items:flex-start; justify-content:space-between; gap:var(--space-3); }
.comparison-item-heading a { color:var(--color-positive-outline); text-underline-offset:.18em; overflow-wrap:anywhere; }
.comparison-remove { flex:none; padding:0; border:0; color:var(--color-text-soft); background:transparent; font:inherit; font-size:12px; text-decoration:underline; cursor:pointer; }
.comparison-stat-best { color:var(--color-positive-outline); font-weight:750; }
.comparison-stat-worst { color:#ff8a8a; font-weight:750; }
.comparison-legend .comparison-best { color:var(--color-positive-outline); }
.comparison-legend .comparison-worst { color:#ff8a8a; }
</style>
