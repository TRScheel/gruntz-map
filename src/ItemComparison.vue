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
      <div class="comparison-toolbar">
        <h2 id="comparison-table-title">{{ group.label }}</h2>
        <q-input v-model="query" :label="equipment ? 'Filter this slot' : 'Filter this weapon type'" dark outlined dense clearable class="comparison-search">
          <template #prepend><q-icon name="search" aria-hidden="true" /></template>
        </q-input>
      </div>
      <q-table v-model:pagination="pagination" :columns="columns" :rows="rows" :rows-per-page-options="[25, 50, 100]"
        :sort-method="sortComparison" row-key="slug" dark flat bordered binary-state-sort aria-labelledby="comparison-table-title" class="comparison-table"
        no-data-label="No items match this filter.">
        <template #body-cell-name="cell">
          <q-td :props="cell" class="comparison-name">
            <a :href="`/item/${cell.row.slug}`" :title="cell.row.slug">{{ cell.value }}</a>
            <small v-if="cell.row.variants > 1">{{ cell.row.variants }} definitions with these stats</small>
            <small v-else-if="duplicateNames.has(cell.value)">{{ cell.row.slug }}</small>
          </q-td>
        </template>
      </q-table>
      <p class="comparison-note">
        A dash marks a value that the definition does not specify.
        <template v-if="equipment">Storage space and storage slots are separate limits.</template>
        <template v-else-if="group.id !== 'Melee'">Capacity uses the declared feed or magazine size. Damage multipliers apply to the ammunition used.</template>
      </p>
    </template>
    <p v-else role="status">No comparison entries were found in the game data.</p>
  </main>
</template>

<script setup>
import { computed, onMounted, ref, shallowRef, watch } from 'vue';

const props = defineProps({ kind: { type: String, required: true } });
const equipment = computed(() => props.kind === 'equipment');
const title = computed(() => equipment.value ? 'Equipment' : 'Weapons');
const groups = shallowRef([]);
const selectedGroup = ref('');
const query = ref('');
const pagination = ref({ sortBy: 'name', descending: false, page: 1, rowsPerPage: 25 });
const loading = ref(true);
const loadError = ref(false);
const group = computed(() => groups.value.find(({ id }) => id === selectedGroup.value));
const rows = computed(() => {
  const terms = (query.value || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  return (group.value?.rows || []).filter((row) => terms.every((word) => `${row.name} ${row.slug}`.toLowerCase().includes(word)));
});
const duplicateNames = computed(() => {
  const seen = new Set(), duplicates = new Set();
  for (const { name } of group.value?.rows || []) {
    if (seen.has(name)) duplicates.add(name);
    seen.add(name);
  }
  return duplicates;
});

const format = (value, unit) => value == null || value === '' ? '—' : `${value}${unit}`;
const sizes = ['Tiny', 'Small', 'Medium', 'Large', 'Huge'];
function sortComparison(data, field, descending) {
  const direction = descending ? -1 : 1;
  return data.sort((left, right) => {
    const a = left[field], b = right[field];
    const aMissing = a == null || a === '', bMissing = b == null || b === '';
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
  ['slots', 'Equip slots'], ['size', 'Size'], ['feed', 'Feed'], ['caliber', 'Caliber'], ['capacity', 'Capacity'],
  ['modes', 'Fire modes'], ['shotDelay', 'Shot delay (ticks)', '', true], ['burst', 'Burst size', '', true],
  ['damage', 'Damage multiplier', '×', true], ['accuracy', 'Accuracy multiplier', '×', true],
  ['scatter', 'Scatter', '', true], ['wieldDelay', 'Wield delay (ticks)', '', true],
  ['flameRange', 'Flame range (tiles)', '', true], ['melee', 'Melee force', '', true],
  ['attackDelay', 'Attack delay (ticks)', '', true], ['throwRange', 'Throw range (tiles)', '', true],
  ['throwDamage', 'Throw damage', '', true],
];
const columns = computed(() => [
  { name: 'name', field: 'name', label: equipment.value ? 'Equipment' : 'Weapon', sortable: true, align: 'left' },
  ...(equipment.value ? equipmentColumns : weaponColumns)
    .filter(([name]) => group.value?.rows.some((row) => row[name] != null && row[name] !== ''))
    .map(([name, label, unit = '', numeric = false]) => ({
      name, field: name, label, sortable: true, align: numeric ? 'right' : 'left',
      format: (value) => format(value, unit),
      classes: name === 'accepts' ? 'comparison-wrap' : undefined,
    })),
]);

watch(selectedGroup, () => { pagination.value = { ...pagination.value, sortBy: 'name', descending: false, page: 1 }; });
watch(query, () => { pagination.value = { ...pagination.value, page: 1 }; });

onMounted(async () => {
  document.title = `${title.value} | Gruntz Mapper`;
  try {
    const response = await fetch(`/api/${props.kind}.json`);
    if (!response.ok) throw new Error('Comparison data is unavailable');
    groups.value = await response.json();
    const defaultGroup = equipment.value ? 'Suit' : 'Rifles';
    selectedGroup.value = groups.value.find(({ id }) => id === defaultGroup)?.id || groups.value[0]?.id || '';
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
.comparison-toolbar { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:var(--space-2); margin-block:var(--space-4) var(--space-2); }
.comparison-toolbar h2 { margin:0; font-size:20px; font-weight:700; line-height:1.3; }
.comparison-search { width:min(100%, 250px); }
.comparison-table { border-color:var(--color-border-control); background:var(--color-surface-panel); }
.comparison-table :deep(.q-table th) { color:var(--color-text-primary); background:var(--color-surface-control); font-size:12px; font-weight:700; }
.comparison-table :deep(.q-table td) { font-variant-numeric:tabular-nums; }
.comparison-table :deep(.q-table th:first-child),.comparison-table :deep(.q-table td:first-child) { position:sticky; z-index:1; left:0; border-right:1px solid var(--color-border-subtle); }
.comparison-table :deep(.q-table td:first-child) { background:var(--color-surface-panel); }
.comparison-table :deep(.q-table td.comparison-wrap) { max-width:240px; white-space:normal; overflow-wrap:anywhere; }
.comparison-table :deep(.q-table td.comparison-name) { min-width:144px; max-width:250px; white-space:normal; }
.comparison-name a { color:var(--color-positive-outline); font-weight:650; text-underline-offset:.18em; }
.comparison-name small { display:block; margin-top:var(--space-1); color:var(--color-text-soft); overflow-wrap:anywhere; }
.comparison-note { margin-block:var(--space-3); }
</style>
