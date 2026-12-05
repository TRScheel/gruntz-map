<template>
  <main class="loadout-page">
    <header class="loadout-heading">
      <div>
        <h1>Loadout Builder</h1>
        <p>Choose equipment by slot and plan what to pack.</p>
      </div>
      <p v-if="ready" class="loadout-count">{{ equippedCount }} of {{ slots.length }} slots filled</p>
    </header>
    <p v-if="loading" role="status">Loading gear…</p>
    <p v-else-if="!ready" role="alert">Loadout gear could not load. Refresh to try again.</p>
    <div v-else class="loadout-groups">
      <section v-for="group in slotGroups" :key="group.title" class="loadout-group">
        <h2><q-icon :name="group.icon" aria-hidden="true" />{{ group.title }}</h2>
        <ul class="loadout-slots">
          <li v-for="slot in group.slots" :key="slot.id" class="loadout-slot">
            <button type="button" class="loadout-slot-button" :class="{ 'is-equipped': equipped[slot.id] }"
              :aria-label="`Choose ${slot.label.toLowerCase()}`" @click="openPicker(slot)">
              <span>
                <span class="slot-label">{{ slot.label }}</span>
                <strong>{{ equipped[slot.id]?.name || 'Empty' }}</strong>
              </span>
              <q-icon :name="equipped[slot.id] ? 'edit' : 'add'" aria-hidden="true" />
            </button>
            <div v-if="equipped[slot.id]" class="loadout-slot-details">
              <a :href="`/item/${equipped[slot.id].slug}`">Item details</a>
              <template v-if="equipped[slot.id].storage">
                <div class="loadout-packing-heading">
                  <span>{{ capacityLabel(equipped[slot.id].storage) }}</span>
                  <button type="button" :aria-label="`Pack item in ${slot.label.toLowerCase()}`" @click="openPicker(slot, true)">
                    <q-icon name="add" aria-hidden="true" /> Pack item
                  </button>
                </div>
                <ul v-if="packed[slot.id]?.length" class="loadout-packed">
                  <li v-for="(item, index) in packed[slot.id]" :key="index">
                    <a :href="`/item/${item.slug}`">{{ item.name }}</a>
                    <button type="button" :aria-label="`Remove ${item.name} from ${slot.label.toLowerCase()}`" @click="unpack(slot.id, index)">
                      <q-icon name="remove_circle_outline" aria-hidden="true" />
                    </button>
                  </li>
                </ul>
              </template>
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
                  <q-item-label v-if="duplicateNames.has(item.name)" caption>{{ item.id }}</q-item-label>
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

const slotGroups = [
  { title: 'Head and face', icon: 'face', slots: [
    { id: 'head', label: 'Head', fits: 'Head' },
    { id: 'eyes', label: 'Eyes', fits: 'Eyes' },
    { id: 'mask', label: 'Mask', fits: 'Mask' },
    { id: 'leftEar', label: 'Left ear', fits: 'Ear' },
    { id: 'rightEar', label: 'Right ear', fits: 'Ear' },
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
    { id: 'leftPocket', label: 'Left pouch', fits: 'Pocket' },
    { id: 'rightPocket', label: 'Right pouch', fits: 'Pocket' },
    { id: 'leftHand', label: 'Left hand', fits: 'Hand' },
    { id: 'rightHand', label: 'Right hand', fits: 'Hand' },
  ] },
];
const slots = slotGroups.flatMap((group) => group.slots);
const storageKey = 'gruntzmapper-loadout-v1';
const catalog = shallowRef([]);
const selectedSlugs = ref({});
const packedSlugs = ref({});
const loading = ref(true);
const ready = ref(false);
const activeSlot = shallowRef(null);
const packing = ref(false);
const pickerOpen = ref(false);
const search = ref('');

const bySlug = computed(() => new Map(catalog.value.map((item) => [item.slug, item])));
const equipped = computed(() => Object.fromEntries(slots.flatMap(({ id, fits }) => {
  const item = bySlug.value.get(selectedSlugs.value[id]);
  return item?.slots.includes(fits) ? [[id, item]] : [];
})));
const equippedCount = computed(() => Object.keys(equipped.value).length);
const packed = computed(() => Object.fromEntries(Object.entries(equipped.value)
  .filter(([, item]) => item.storage)
  .map(([id]) => [id, (packedSlugs.value[id] || []).map((slug) => bySlug.value.get(slug)).filter(Boolean)])));

const candidates = computed(() => {
  if (!activeSlot.value) return [];
  const fits = packing.value ? 'Hand' : activeSlot.value.fits;
  return catalog.value.filter((item) => item.slots.includes(fits));
});
const duplicateNames = computed(() => {
  const seen = new Set(), duplicates = new Set();
  for (const { name } of candidates.value) {
    if (seen.has(name)) duplicates.add(name);
    seen.add(name);
  }
  return duplicates;
});
const matches = computed(() => {
  const terms = (search.value || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return candidates.value;
  return candidates.value.filter(({ name, id, aliases }) => {
    const text = [name, id, ...(aliases || [])].join(' ').toLowerCase();
    return terms.every((term) => text.includes(term));
  });
});

function capacityLabel({ slots, space, maxSize }) {
  return [
    slots > 0 ? `${slots} ${slots === 1 ? 'slot' : 'slots'}` : '',
    space > 0 ? `${space} space` : '',
    maxSize ? `Max size ${maxSize}` : '',
  ].filter(Boolean).join(' · ') || 'Storage';
}

function openPicker(slot, pack = false) {
  activeSlot.value = slot;
  packing.value = pack;
  search.value = '';
  pickerOpen.value = true;
}

function choose(item) {
  const { id } = activeSlot.value;
  if (packing.value) {
    packedSlugs.value[id] = [...(packedSlugs.value[id] || []), item.slug];
  } else if (item) {
    selectedSlugs.value[id] = item.slug;
    if (!item.storage) delete packedSlugs.value[id];
  } else {
    delete selectedSlugs.value[id];
    delete packedSlugs.value[id];
  }
  pickerOpen.value = false;
}

function unpack(id, index) {
  packedSlugs.value[id].splice(index, 1);
}

watch([selectedSlugs, packedSlugs], () => {
  if (!ready.value) return;
  try {
    localStorage.setItem(storageKey, JSON.stringify({ selected: selectedSlugs.value, packed: packedSlugs.value }));
  } catch {
    // The loadout remains available for this visit when storage is disabled.
  }
}, { deep: true });

onMounted(async () => {
  document.title = 'Loadout Builder | Gruntz Mapper';
  try {
    const response = await fetch('/api/loadout.json');
    if (!response.ok) throw new Error('Loadout gear is unavailable');
    catalog.value = await response.json();
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      for (const { id, fits } of slots) {
        const item = bySlug.value.get(saved?.selected?.[id]);
        if (!item?.slots.includes(fits)) continue;
        selectedSlugs.value[id] = item.slug;
        const items = saved?.packed?.[id];
        if (item.storage && Array.isArray(items)) packedSlugs.value[id] = items.filter((slug) => bySlug.value.has(slug));
      }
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
.loadout-groups { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); align-items:start; gap:var(--space-4); }
.loadout-group { border:1px solid var(--color-border-section); border-radius:var(--radius-panel); background:var(--color-surface-panel); overflow:hidden; }
.loadout-group h2,.loadout-picker h2 { margin:0; font-size:1.125rem; line-height:1.3; }
.loadout-group h2 { display:flex; align-items:center; gap:var(--space-2); padding:var(--space-3) var(--space-4); border-bottom:1px solid var(--color-border-subtle); }
.loadout-group h2 .q-icon { color:var(--color-positive-outline); }
.loadout-slots,.loadout-packed { list-style:none; padding:0; margin:0; }
.loadout-slot { border-bottom:1px solid var(--color-border-subtle); }
.loadout-slot:last-child { border-bottom:0; }
.loadout-slot-button { display:flex; align-items:center; justify-content:space-between; gap:var(--space-3); width:100%; min-height:var(--height-toolbar); padding:var(--space-2) var(--space-4); border:0; text-align:left; color:var(--color-text-muted); background:transparent; cursor:pointer; }
.loadout-slot-button:hover,.loadout-option:hover { background:var(--color-surface-control); }
.loadout-slot-button:focus-visible,.loadout-packing-heading button:focus-visible,.loadout-packed button:focus-visible { outline:2px solid var(--color-positive-outline); outline-offset:-2px; }
.loadout-slot-button.is-equipped { color:var(--color-positive-outline); }
.slot-label { display:block; color:var(--color-text-soft); font-size:.8125rem; }
.loadout-slot-button strong { display:block; font-size:.9375rem; font-weight:650; overflow-wrap:anywhere; }
.loadout-slot-details { padding:0 var(--space-4) var(--space-2); font-size:.8125rem; }
.loadout-slot-details a { color:var(--color-positive-outline); text-underline-offset:.16em; overflow-wrap:anywhere; }
.loadout-packing-heading,.loadout-packed li { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:var(--space-1) var(--space-2); }
.loadout-packing-heading { margin-top:var(--space-1); color:var(--color-text-soft); }
.loadout-packing-heading button,.loadout-packed button { min-height:var(--height-control-dense); padding-inline:var(--space-2); border:0; border-radius:var(--radius-control); cursor:pointer; color:var(--color-positive-outline); background:var(--color-surface-control); }
.loadout-packed li { padding:var(--space-1) 0; border-top:1px solid var(--color-border-subtle); }
.loadout-picker { width:min(100%, 540px); color:var(--color-text-primary); background:var(--color-surface-dialog); }
.loadout-picker-heading { display:flex; justify-content:space-between; align-items:center; gap:var(--space-2); }
.loadout-picker-body { padding-top:0; }
.loadout-results { max-height:min(52vh,440px); margin-top:var(--space-2); }
.loadout-option { width:100%; min-height:var(--height-toolbar); border:0; border-bottom:1px solid var(--color-border-subtle); color:inherit; text-align:left; background:transparent; }
.loadout-option :deep(.q-item__label--caption) { overflow-wrap:anywhere; }
@media (max-width: 760px) { .loadout-groups { grid-template-columns:minmax(0,1fr); } }
</style>
