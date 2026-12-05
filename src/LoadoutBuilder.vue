<template>
  <main class="loadout-page">
    <header class="loadout-heading">
      <div>
        <h1>Loadout Builder</h1>
        <p>Choose equipment by slot and plan what to pack.</p>
      </div>
      <p v-if="started" class="loadout-count">{{ equippedCount }} of {{ slots.length }} slots filled</p>
    </header>
    <p v-if="loading" role="status">Loading gear…</p>
    <p v-else-if="!ready" role="alert">Loadout gear could not load. Refresh to try again.</p>
    <form v-else class="loadout-starting-gear" @submit.prevent="applyPreset">
      <h2>Starting gear</h2>
      <div class="loadout-starting-fields">
        <label>Game mode
          <select v-model="selectedMode">
            <option value="" disabled>Choose a mode</option>
            <option v-for="mode in startingGear.modes" :key="mode.id" :value="mode.id">{{ mode.name }}</option>
          </select>
        </label>
        <label>Map
          <select v-model="selectedMap">
            <option value="">Any map</option>
            <option v-for="map in startingGear.maps" :key="map.id" :value="map.id">{{ map.name }}</option>
          </select>
        </label>
        <label>Class
          <select v-model="selectedClass" :disabled="!selectedMode" @change="applyFirstPreset">
            <option value="" disabled>{{ selectedMode ? 'Choose a class' : 'Choose a mode first' }}</option>
            <optgroup v-for="[branch, options] in classGroups" :key="branch" :label="branch">
              <option v-for="{ id, label } in options" :key="id" :value="id">{{ label }}</option>
            </optgroup>
          </select>
        </label>
      </div>
      <div class="loadout-starting-actions">
        <q-btn type="submit" color="positive" unelevated no-caps :disable="!chosenPreset"
          :label="started ? 'Replace with starting gear' : 'Use starting gear'" />
        <q-btn v-if="!started" flat no-caps label="Start blank" @click="started = true" />
        <p v-if="selectedMode && !classGroups.size" role="status">No starting classes are listed for this mode and map.</p>
        <p v-else-if="activePresetName" role="status">Based on {{ activePresetName }}</p>
      </div>
    </form>
    <LoadoutStats v-if="ready && started" :draft="draft" :slots="slots" :catalog="bySlug" :source-plan="sourcePlan" />
    <div v-if="ready && started" class="loadout-groups">
      <section v-for="group in slotGroups" :key="group.title" class="loadout-group">
        <h2><q-icon :name="group.icon" aria-hidden="true" />{{ group.title }}</h2>
        <ul class="loadout-slots">
          <li v-for="slot in group.slots" :key="slot.id" class="loadout-slot">
            <div class="loadout-slot-heading">
              <button type="button" class="loadout-slot-button" :class="{ 'is-equipped': equipped[slot.id] }"
                :aria-label="`Choose ${slot.label.toLowerCase()}`" @click="openPicker(slot)">
                <span>
                  <span class="slot-label">{{ slot.label }}</span>
                  <strong :data-source="sourcePlan.byItem.get(draft[slot.id])?.kind">{{ equipped[slot.id]?.name || 'Empty' }}{{ pillBottleLabel(draft[slot.id]) }}</strong>
                </span>
                <q-icon :name="equipped[slot.id] ? 'edit' : 'add'" aria-hidden="true" />
              </button>
              <q-btn v-if="equipped[slot.id]" type="button" flat dense round icon="remove_circle_outline" class="loadout-slot-remove"
                :aria-label="`Remove ${equipped[slot.id].name} from ${slot.label.toLowerCase()}`" @click="emptySlot(slot.id)" />
            </div>
            <div v-if="equipped[slot.id]" class="loadout-slot-details">
              <div class="loadout-slot-source">
                <a v-if="equipped[slot.id].slug" :href="`/item/${equipped[slot.id].slug}`">Item details</a>
                <LoadoutSourceChoice :source="sourcePlan.byItem.get(draft[slot.id])" :name="draft[slot.id].name"
                  :data-source="sourcePlan.byItem.get(draft[slot.id]).kind" @select="selectSource(draft[slot.id], $event)" />
              </div>
              <template v-if="equipped[slot.id].storage">
                <div class="loadout-packing-heading">
                  <span class="loadout-capacity">{{ storageCapacityLabel(equipped[slot.id].storage, draft[slot.id].children) }}</span>
                  <button type="button" :aria-label="`Pack item in ${slot.label.toLowerCase()}`" @click="openPicker(slot, true)">
                    <q-icon name="add" aria-hidden="true" /> Pack item
                  </button>
                </div>
              </template>
              <div v-if="draft[slot.id].children?.length">
                <q-btn flat dense no-caps
                  :icon="slotContentsExpanded(slot.id) ? 'expand_less' : 'expand_more'"
                  :label="slotContentsExpanded(slot.id) ? 'Hide contents' : 'Show contents'"
                  :aria-expanded="slotContentsExpanded(slot.id)" :aria-controls="`loadout-contents-${slot.id}`"
                  @click="contentsOpen[slot.id] = !slotContentsExpanded(slot.id)" />
                <ul v-show="slotContentsExpanded(slot.id)" :id="`loadout-contents-${slot.id}`" class="loadout-packed">
                  <li v-for="(item, index) in draft[slot.id].children" :key="`${index}-${item.slug}`">
                    <LoadoutGear :item="item" :catalog="bySlug" :sources="sourcePlan.byItem" :location="slot.label.toLowerCase()"
                      @select-source="selectSource" @remove="removePackedItem(draft[slot.id], index)" @remove-child="removePackedItem" />
                  </li>
                </ul>
              </div>
            </div>
          </li>
        </ul>
      </section>
    </div>
    <q-dialog v-model="pickerOpen" aria-labelledby="loadout-picker-title">
      <q-card dark class="loadout-picker">
        <q-card-section class="loadout-picker-heading">
          <h2 id="loadout-picker-title">{{ packing ? `Pack ${activeSlot?.label.toLowerCase()}` : `Choose ${activeSlot?.label.toLowerCase()}` }}</h2>
          <q-btn v-close-popup flat round dense icon="close" aria-label="Close gear picker" />
        </q-card-section>
        <q-card-section class="loadout-picker-body">
          <q-input v-model="search" autofocus dark outlined dense clearable label="Search gear" class="loadout-search">
            <template #prepend><q-icon name="search" aria-hidden="true" /></template>
          </q-input>
          <p v-if="!matches.length" role="status">No gear matches this search.</p>
          <q-virtual-scroll v-else :key="search" :items="matches" :virtual-scroll-item-size="52" class="loadout-results">
            <template #default="{ item }">
              <q-item :key="item.slug" clickable tag="button" type="button" class="loadout-option" @click="choose(item)">
                <q-item-section>
                  <q-item-label>{{ item.name }}</q-item-label>
                  <q-item-label caption :data-source="item.sourceKind">{{ item.sourceLabel }}</q-item-label>
                </q-item-section>
                <q-item-section v-if="item.size" side>{{ item.size }}</q-item-section>
              </q-item>
            </template>
          </q-virtual-scroll>
        </q-card-section>
        <q-card-actions v-if="!packing && equipped[activeSlot?.id]">
          <q-btn flat no-caps label="Empty slot" @click="choose(null)" />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </main>
</template>

<script setup>
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import LoadoutGear from './LoadoutGear.vue';
import LoadoutSourceChoice from './LoadoutSourceChoice.vue';
import LoadoutStats from './LoadoutStats.vue';
import { pillBottleLabel } from './loadout-pill-bottles.js';
import { storageCapacityLabel } from './loadout-storage.js';
import { initialGear, loadoutSourceOptions, planLoadoutSources, restoreStartingSources, sourceLabels } from './loadout-sources.js';

const slotGroups = [
  { title: 'Head and face', icon: 'face', slots: [
    { id: 'head', label: 'Head', fits: 'Head' },
    { id: 'eyes', label: 'Eyes', fits: 'Eyes' },
    { id: 'mask', label: 'Mask', fits: 'Mask' },
    { id: 'leftEar', label: 'Left ear', fits: 'Ear', gameSlot: 'EarLeft' },
    { id: 'rightEar', label: 'Right ear', fits: 'Ear', gameSlot: 'EarRight' },
  ] },
  { title: 'Clothing', icon: 'checkroom', slots: [
    { id: 'uniform', label: 'Uniform', fits: 'Uniform' },
    { id: 'suit', label: 'Outerwear', fits: 'Suit' },
    { id: 'gloves', label: 'Gloves', fits: 'Gloves' },
    { id: 'shoes', label: 'Footwear', fits: 'Shoes' },
    { id: 'accessory', label: 'Uniform accessory', fits: 'Accessory' },
    { id: 'id', label: 'ID', fits: 'Id' },
  ] },
  { title: 'Carry', icon: 'inventory_2', slots: [
    { id: 'back', label: 'Back', fits: 'Back' },
    { id: 'belt', label: 'Belt', fits: 'Belt' },
    { id: 'suitStorage', label: 'Suit storage', fits: 'SuitStorage' },
    { id: 'leftPocket', label: 'Left pouch', fits: 'Pocket', gameSlot: 'PocketLeft' },
    { id: 'rightPocket', label: 'Right pouch', fits: 'Pocket', gameSlot: 'PocketRight' },
    { id: 'leftHand', label: 'Left hand', fits: 'Hand', gameSlot: 'LeftHand' },
    { id: 'rightHand', label: 'Right hand', fits: 'Hand', gameSlot: 'RightHand' },
  ] },
];
const slots = slotGroups.flatMap((group) => group.slots);
const storageKey = 'gruntzmapper-loadout-v1';
const catalog = shallowRef([]);
const startingGear = shallowRef({ modes: [], maps: [], presets: [] });
const sourcing = shallowRef({ items: {}, atmMaps: [], qmMaps: [] });
const draft = ref({});
const contentsOpen = ref({});
const started = ref(false);
const selectedMode = ref('');
const selectedMap = ref('');
const selectedClass = ref('');
const activePreset = ref('');
const loading = ref(true);
const ready = ref(false);
const activeSlot = shallowRef(null);
const packing = ref(false);
const pickerOpen = ref(false);
const search = ref('');

const bySlug = computed(() => new Map(catalog.value.map((item) => [item.slug, item])));
const equipped = computed(() => Object.fromEntries(Object.entries(draft.value)
  .map(([id, item]) => [id, bySlug.value.get(sourcePlan.value.byItem.get(item)?.slug) || item])));
const equippedCount = computed(() => Object.keys(draft.value).length);
const mapNames = computed(() => new Map(startingGear.value.maps.map(({ id, name }) => [id, name])));
const sourcePlan = computed(() => planLoadoutSources(draft.value, sourcing.value, selectedMap.value, mapNames.value));
const modePresets = computed(() => startingGear.value.presets.filter(({ modes }) => modes.includes(selectedMode.value)));
const availablePresets = computed(() => modePresets.value.filter(({ maps }) => !selectedMap.value || maps.includes(selectedMap.value)));
const chosenPreset = computed(() => availablePresets.value.find(({ id }) => id === selectedClass.value));
const classGroups = computed(() => {
  const names = new Map();
  for (const { name } of modePresets.value) names.set(name, (names.get(name) || 0) + 1);
  const options = availablePresets.value.map(({ id, name, branch }) => ({
    id, branch, label: names.get(name) > 1
      ? `${name} (${id.startsWith('Loadout.Anomaly.') ? 'Anomaly gear' : 'Standard gear'})`
      : name,
  }));
  const groups = new Map();
  for (const option of options.sort((a, b) => a.branch.localeCompare(b.branch) || a.label.localeCompare(b.label))) {
    if (!groups.has(option.branch)) groups.set(option.branch, []);
    groups.get(option.branch).push(option);
  }
  return groups;
});
const activePresetName = computed(() => startingGear.value.presets.find(({ id }) => id === activePreset.value)?.name);

watch(availablePresets, (presets) => {
  if (!presets.some(({ id }) => id === selectedClass.value)) selectedClass.value = '';
});

function applyPreset() {
  const preset = chosenPreset.value;
  if (!preset) return;
  draft.value = Object.fromEntries(slots.flatMap(({ id, fits, gameSlot }) => {
    const item = preset.equipment[gameSlot || fits];
    return item ? [[id, initialGear(item)]] : [];
  }));
  contentsOpen.value = {};
  activePreset.value = preset.id;
  started.value = true;
}

function applyFirstPreset() {
  if (!started.value) applyPreset();
}

const candidates = computed(() => {
  if (!activeSlot.value) return [];
  const fits = packing.value ? 'Hand' : activeSlot.value.fits;
  return catalog.value.filter((item) => item.slots.includes(fits));
});
const candidateGroups = computed(() => {
  const groups = new Map();
  for (const item of candidates.value) {
    const key = item.name.trim().toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return [...groups.values()].map((group) => {
    const variants = group.sort((a, b) => a.id.length - b.id.length || a.id.localeCompare(b.id));
    const [canonical] = variants;
    const variantSlugs = variants.map(({ slug }) => slug);
    const options = loadoutSourceOptions({ slug: canonical.slug, variantSlugs }, sourcing.value, selectedMap.value, mapNames.value);
    const kinds = [...new Set(options.map(({ kind }) => kind))];
    const preferred = variants.find(({ slug }) => options.some((option) => option.slug === slug)) || canonical;
    return {
      ...preferred,
      variantSlugs,
      sourceKind: kinds.length === 1 ? kinds[0] : kinds.length ? 'pending' : 'unavailable',
      sourceLabel: kinds.length ? kinds.map((kind) => sourceLabels[kind]).join(' · ') : sourceLabels.unavailable,
      terms: variants.map(({ name, id, slug, aliases }) => [name, id, slug, ...(aliases || [])].join(' ').toLowerCase()),
    };
  });
});
const matches = computed(() => {
  const terms = (search.value || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return candidateGroups.value;
  return candidateGroups.value.filter((item) => item.terms.some((text) => terms.every((term) => text.includes(term))));
});

function slotContentsExpanded(id) {
  return contentsOpen.value[id] ?? !pillBottleLabel(draft.value[id]);
}

function selectSource(item, id) {
  item.sourceId = id;
}

function openPicker(slot, pack = false) {
  activeSlot.value = slot;
  packing.value = pack;
  search.value = '';
  pickerOpen.value = true;
}

function choose(item) {
  const { id } = activeSlot.value;
  const gear = item && {
    slug: item.slug, name: item.name, spawned: false,
    variantSlugs: item.variantSlugs?.length > 1 ? item.variantSlugs : undefined,
  };
  if (packing.value) {
    const entry = draft.value[id];
    entry.children = [...(entry.children || []), { ...gear, kind: 'With' }];
  } else if (item) {
    if (!item.variantSlugs.includes(draft.value[id]?.slug)) {
      const packed = item.storage ? draft.value[id]?.children?.filter(({ kind }) => kind === 'With') : undefined;
      draft.value[id] = { ...gear, children: packed };
      delete contentsOpen.value[id];
    }
  } else {
    emptySlot(id);
  }
  pickerOpen.value = false;
}

function emptySlot(id) {
  delete draft.value[id];
  delete contentsOpen.value[id];
}

function removePackedItem(container, index) {
  container.children.splice(index, 1);
}

watch([draft, started, selectedMode, selectedMap, selectedClass, activePreset], () => {
  if (!ready.value) return;
  try {
    localStorage.setItem(storageKey, JSON.stringify({
      draft: draft.value, started: started.value, mode: selectedMode.value, map: selectedMap.value,
      role: selectedClass.value, preset: activePreset.value, sourceVersion: 1,
    }));
  } catch {
    // The loadout remains available for this visit when storage is disabled.
  }
}, { deep: true });

onMounted(async () => {
  document.title = 'Loadout Builder | Gruntz Mapper';
  try {
    const responses = await Promise.all(['/api/loadout.json', '/api/loadout-presets.json', '/api/loadout-sources.json']
      .map((url) => fetch(url)));
    if (responses.some((response) => !response.ok)) throw new Error('Loadout gear is unavailable');
    [catalog.value, startingGear.value, sourcing.value] = await Promise.all(responses.map((response) => response.json()));
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      selectedMode.value = saved?.mode || '';
      selectedMap.value = saved?.map || '';
      selectedClass.value = saved?.role || '';
      activePreset.value = saved?.preset || '';
      const original = !saved?.sourceVersion && startingGear.value.presets.find(({ id }) => id === activePreset.value)?.equipment;
      for (const { id, fits, gameSlot } of slots) {
        const entry = saved?.draft?.[id];
        if (entry?.name) {
          draft.value[id] = restoreStartingSources(entry, original?.[gameSlot || fits]);
        } else {
          const item = bySlug.value.get(saved?.selected?.[id]);
          if (!item) continue;
          const packed = saved?.packed?.[id];
          const children = Array.isArray(packed) ? packed.flatMap((slug) => {
            const packedItem = bySlug.value.get(slug);
            return packedItem ? [{ slug, name: packedItem.name, kind: 'With' }] : [];
          }) : undefined;
          draft.value[id] = { slug: item.slug, name: item.name, children };
        }
      }
      started.value = Boolean(saved?.started || Object.keys(draft.value).length);
    } catch {
      // An empty draft is available when saved data cannot be read.
    }
    ready.value = Array.isArray(catalog.value);
  } catch {
    ready.value = false;
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped>
.loadout-page { width:min(100%, 1120px); margin-inline:auto; }
.loadout-heading { display:flex; flex-wrap:wrap; align-items:end; justify-content:space-between; gap:var(--space-3); margin-bottom:var(--space-4); }
.loadout-heading h1 { margin:0 0 var(--space-2); font-size:clamp(26px,5vw,40px); line-height:1.1; }
.loadout-heading p { margin:0; color:var(--color-text-soft); }
.loadout-count { font-size:.875rem; font-variant-numeric:tabular-nums; }
.loadout-starting-gear { padding:var(--space-4); margin-bottom:var(--space-4); border:1px solid var(--color-border-section); border-radius:var(--radius-panel); background:var(--color-surface-panel); }
.loadout-starting-gear h2 { margin:0 0 var(--space-3); font-size:1.125rem; line-height:1.3; }
.loadout-starting-fields { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:var(--space-3); }
.loadout-starting-fields label { display:grid; gap:var(--space-1); color:var(--color-text-soft); font-size:.875rem; }
.loadout-starting-fields select { width:100%; min-height:var(--height-control-action); padding-inline:var(--space-2); border:1px solid var(--color-border-control); border-radius:var(--radius-control); color:var(--color-text-primary); background:var(--color-surface-control); color-scheme:dark; font:inherit; }
.loadout-starting-actions { display:flex; flex-wrap:wrap; align-items:center; gap:var(--space-2); margin-top:var(--space-3); }
.loadout-starting-actions p { margin:0; color:var(--color-text-soft); }
.loadout-groups { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); align-items:start; gap:var(--space-4); }
.loadout-group { border:1px solid var(--color-border-section); border-radius:var(--radius-panel); background:var(--color-surface-panel); overflow:hidden; }
.loadout-group h2,.loadout-picker h2 { margin:0; font-size:1.125rem; line-height:1.3; }
.loadout-group h2 { display:flex; align-items:center; gap:var(--space-2); padding:var(--space-3) var(--space-4); border-bottom:1px solid var(--color-border-subtle); }
.loadout-group h2 .q-icon { color:var(--color-positive-outline); }
.loadout-slots,.loadout-packed { list-style:none; padding:0; margin:0; }
.loadout-slot { border-bottom:1px solid var(--color-border-subtle); }
.loadout-slot:last-child { border-bottom:0; }
.loadout-slot-heading { display:flex; align-items:flex-start; }
.loadout-slot-remove { flex:none; margin:var(--space-2) var(--space-2) 0 0; color:var(--color-text-soft); }
.loadout-slot-button { display:flex; flex:1; align-items:center; justify-content:space-between; gap:var(--space-3); min-width:0; min-height:var(--height-toolbar); padding:var(--space-2) var(--space-4); border:0; text-align:left; color:var(--color-text-muted); background:transparent; cursor:pointer; }
.loadout-slot-button:hover,.loadout-option:hover { background:var(--color-surface-control); }
.loadout-slot-button:focus-visible,.loadout-packing-heading button:focus-visible { outline:2px solid var(--color-positive-outline); outline-offset:-2px; }
.loadout-slot-button.is-equipped { color:var(--color-positive-outline); }
.slot-label { display:block; color:var(--color-text-soft); font-size:.8125rem; }
.loadout-slot-button strong { display:block; font-size:.9375rem; font-weight:650; overflow-wrap:anywhere; }
.loadout-slot-details { padding:0 var(--space-4) var(--space-2); font-size:.8125rem; }
.loadout-slot-source { display:flex; flex-wrap:wrap; align-items:center; gap:var(--space-1) var(--space-2); }
.loadout-slot-details :deep(a) { color:var(--loadout-source-color, var(--color-positive-outline)); text-underline-offset:.16em; overflow-wrap:anywhere; }
.loadout-packing-heading { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:var(--space-1) var(--space-2); }
.loadout-packing-heading { margin-top:var(--space-1); color:var(--color-text-soft); }
.loadout-packing-heading button { min-height:var(--height-control-dense); padding-inline:var(--space-2); border:0; border-radius:var(--radius-control); cursor:pointer; color:var(--color-positive-outline); background:var(--color-surface-control); }
.loadout-packed > li { padding:var(--space-1) 0; border-top:1px solid var(--color-border-subtle); overflow-wrap:anywhere; }
.loadout-picker { width:min(100%, 540px); color:var(--color-text-primary); background:var(--color-surface-dialog); }
.loadout-picker-heading { display:flex; justify-content:space-between; align-items:center; gap:var(--space-2); }
.loadout-picker-body { padding-top:0; }
.loadout-results { max-height:min(52vh,440px); margin-top:var(--space-2); }
.loadout-option { width:100%; min-height:var(--height-toolbar); border:0; border-bottom:1px solid var(--color-border-subtle); color:inherit; text-align:left; background:transparent; }
.loadout-option :deep(.q-item__label--caption) { overflow-wrap:anywhere; }
@media (max-width: 760px) { .loadout-groups,.loadout-starting-fields { grid-template-columns:minmax(0,1fr); } }
</style>
