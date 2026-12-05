<template>
  <main class="comparison-page">
    <header class="comparison-heading">
      <h1>{{ title }}</h1>
      <p>{{ equipment ? 'Compare protection, storage, and movement penalties by equipment slot.' : 'Compare firearm handling and melee stats by weapon type.' }}</p>
    </header>
    <p v-if="loading" role="status">Loading {{ title.toLowerCase() }}…</p>
    <p v-else-if="loadError" role="alert">The comparison data could not load. Refresh to try again.</p>
    <template v-else-if="group">
      <div class="comparison-groups" role="group" :aria-label="equipment ? 'Equipment slot' : 'Weapon type'">
        <q-btn v-for="option in groups" :key="option.id" :label="option.label" :aria-pressed="selectedGroup === option.id"
          :color="selectedGroup === option.id ? 'positive' : 'dark'" dense no-caps unelevated @click="selectedGroup = option.id" />
      </div>
      <div ref="comparisonToolbar" class="comparison-toolbar">
        <h2 id="comparison-table-title">{{ group.label }}</h2>
        <q-btn v-if="activeFilters.length || peerItem" label="Clear filters" flat dense no-caps @click="clearFilters" />
      </div>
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
      <q-table v-model:pagination="pagination" :columns="columns" :rows="rows" :rows-per-page-options="[25, 50, 100]"
        :grid="mobile" :sort-method="sortComparison" row-key="slug" dark flat bordered binary-state-sort
        aria-labelledby="comparison-table-title" class="comparison-table"
        no-data-label="No items match this filter.">
        <template #header="header">
          <q-tr :props="header">
            <q-th v-for="column in header.cols" :key="column.name" :props="header">{{ column.label }}</q-th>
          </q-tr>
          <tr class="comparison-filters">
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
          </q-td>
        </template>
        <template #item="{ row }">
          <div class="col-12 col-sm-6 q-pa-xs">
            <article class="comparison-card">
              <div class="comparison-name">
                <h3><a :href="`/item/${row.slug}`" @click="saveView">{{ row.name }}</a></h3>
                <small v-if="!peerItem && peerCount(row)">
                  <button type="button" class="comparison-peers" @click="showPeers(row)">{{ peerLabel(row) }}</button>
                </small>
                <small v-else-if="peerItem || duplicateNames.has(row.name)">{{ row.slug }}</small>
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
      <p class="comparison-note">
        <template v-if="!mobile">A dash marks a value that the definition does not specify.</template>
        <template v-if="equipment">Storage space and storage slots are separate limits.</template>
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

const props = defineProps({ kind: { type: String, required: true } });
const savedView = window.history.state?.comparisonView;
const $q = useQuasar();
const mobile = computed(() => $q.screen.width <= 760);
const equipment = computed(() => props.kind === 'equipment');
const title = computed(() => equipment.value ? 'Equipment' : 'Weapons');
const groups = shallowRef([]);
const selectedGroup = ref('');
const columnFilters = ref({});
const filtersOpen = ref(savedView?.filtersOpen ?? false);
const comparisonToolbar = ref(null);
const peerItem = shallowRef(null);
const pagination = ref({ sortBy: 'name', descending: false, page: 1, rowsPerPage: 25 });
const loading = ref(true);
const loadError = ref(false);
const group = computed(() => groups.value.find(({ id }) => id === selectedGroup.value));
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
const columns = computed(() => [
  { name: 'name', field: 'name', label: equipment.value ? 'Equipment' : 'Weapon', sortable: true, align: 'left' },
  ...(equipment.value ? equipmentColumns : weaponColumns)
    .filter(([name]) => group.value?.rows.some((row) => hasValue(row[name])))
    .map(([name, label, unit = '', numeric = false]) => ({
      name, field: name, label, unit, numeric, sortable: true, align: numeric ? 'right' : 'left',
      format: !equipment.value && name === 'melee' ? (value, row) => formatDamage(value, damagePerSecond(value, row.attackDelay))
        : (value) => format(value, unit),
      classes: name === 'accepts' ? 'comparison-wrap' : undefined,
    })),
]);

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
    activeFilters.value.every((filter) => matchesColumn(row, filter)));
});

watch(selectedGroup, () => {
  clearFilters();
  pagination.value = { ...pagination.value, sortBy: 'name', descending: false, page: 1 };
});
watch(activeFilters, () => { pagination.value = { ...pagination.value, page: 1 }; });

onMounted(async () => {
  document.title = `${title.value} | Gruntz Mapper`;
  try {
    const response = await fetch(`/api/${props.kind}.json`);
    if (!response.ok) throw new Error('Comparison data is unavailable');
    groups.value = await response.json();
    const defaultGroup = equipment.value ? 'Suit' : 'Rifles';
    selectedGroup.value = groups.value.find(({ id }) => id === savedView?.group)?.id
      || groups.value.find(({ id }) => id === defaultGroup)?.id || groups.value[0]?.id || '';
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
.comparison-groups { display:flex; flex-wrap:wrap; gap:var(--space-2); margin-block:var(--space-4); }
.comparison-groups .q-btn { min-height:var(--height-control-dense); padding-inline:var(--space-field); }
.comparison-toolbar { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:var(--space-2); margin-block:var(--space-4) var(--space-2); scroll-margin-top:64px; }
.comparison-toolbar h2 { margin:0; font-size:20px; font-weight:700; line-height:1.3; }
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
.comparison-card h3 { margin:0; font-size:16px; line-height:1.3; overflow-wrap:anywhere; }
.comparison-card-stats { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:var(--space-2) var(--space-3); margin:var(--space-2) 0 0; }
.comparison-card-stats div { min-width:0; }
.comparison-card-stats dt { color:var(--color-text-soft); font-size:12px; }
.comparison-card-stats dd { margin:0; font-weight:600; font-variant-numeric:tabular-nums; overflow-wrap:anywhere; }
.comparison-card-stats:empty { display:none; }
</style>
