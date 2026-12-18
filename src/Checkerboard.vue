<template>
  <main class="checkerboard-page" aria-label="Checkerboard terrain">
    <div class="checkerboard-terrain" :style="terrainStyle" aria-hidden="true">
      <span v-for="tile in tileCount" :key="tile" class="checkerboard-tile">
        <FortificationSprite :sprite="grass" :atlas-scale="data.atlasScale" fit="tile" />
      </span>
    </div>
    <div class="checkerboard-grid" aria-hidden="true"></div>
    <div class="checkerboard-markers" :style="terrainStyle">
      <button v-for="tile in tileCount" :key="tile" class="checkerboard-cell" type="button"
        :aria-label="cellLabel(tile - 1)" :title="cellTitle(tile - 1)" aria-haspopup="dialog"
        @click="openPicker(tile - 1)">
        <EnemyPortrait v-if="unitAt(tile - 1)" :sprite="sprites[markers[cellKey(tile - 1)]]" />
      </button>
    </div>

    <dialog ref="pickerDialog" class="enemy-picker-dialog" aria-labelledby="enemy-picker-title" @close="pickerOpen = false">
      <section class="enemy-picker">
        <header class="enemy-picker-header">
          <div>
            <h1 id="enemy-picker-title">Place an enemy or emplacement</h1>
            <p>{{ selectedSquareLabel }}</p>
          </div>
          <button class="enemy-picker-close" type="button" aria-label="Close enemy picker" @click="pickerOpen = false">×</button>
        </header>
        <label class="enemy-picker-search">
          <span>Find an enemy</span>
          <input v-model="enemyFilter" type="search" placeholder="Search names or groups" />
        </label>
        <div class="enemy-picker-roster">
          <p v-if="spritesLoading" class="enemy-picker-status" role="status">Loading enemy sprites…</p>
          <section v-for="group in filteredGroups" :key="group.id" class="enemy-picker-group" :aria-label="group.label">
            <h2>{{ group.label }}</h2>
            <div class="enemy-picker-options">
              <button v-for="unit in group.units" :key="unit.id" class="enemy-picker-option" type="button"
                :aria-pressed="markers[cellKey(selectedIndex)] === unit.id" @click="placeEnemy(unit)">
                <EnemyPortrait :sprite="sprites[unit.id]" />
                <span>{{ unit.name }}</span>
              </button>
            </div>
          </section>
          <p v-if="!filteredGroups.length" class="enemy-picker-status">No enemies match that search.</p>
          </div>
        <footer class="enemy-picker-footer">
          <button v-if="unitAt(selectedIndex)" type="button" class="enemy-picker-remove" @click="clearSquare">Clear this square</button>
          <span v-else></span>
          <button type="button" class="enemy-picker-done" @click="pickerOpen = false">Done</button>
        </footer>
      </section>
    </dialog>
  </main>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import data from 'virtual:fortifications';
import FortificationSprite from './FortificationSprite.vue';
import EnemyPortrait from './EnemyPortrait.vue';
import { enemyGuideGroups } from './enemy-guide-data.js';

defineProps({ fullScreen: Boolean });

const tileSize = 64;
const grass = data.sprites.grass[0];
const enemyGroups = [
  ...Object.entries(enemyGuideGroups).map(([id, group]) => ({ id, label: group.label, units: group.units })),
  { id: 'marine-equipment', label: 'Emplacements & armed Marines', units: [
    { id: 'checkerboard-m2', name: 'M2 emplacement, facing right' },
    { id: 'checkerboard-m60', name: 'M60 emplacement, facing right' },
    { id: 'checkerboard-heavy-pulse', name: 'Marine with heavy pulse rifle, facing right' },
    { id: 'checkerboard-pulse-mk2', name: 'Marine with Pulse Rifle Mk2, facing right' },
  ] },
];
const viewport = ref({ width: 0, height: 0 });
const sprites = ref({});
const spritesLoading = ref(true);
const markers = ref({});
const selectedIndex = ref(0);
const pickerOpen = ref(false);
const pickerDialog = ref(null);
const enemyFilter = ref('');
const columns = computed(() => Math.ceil(viewport.value.width / tileSize));
const rows = computed(() => Math.ceil(viewport.value.height / tileSize));
const tileCount = computed(() => columns.value * rows.value);
const selectedSquareLabel = computed(() => `Column ${selectedIndex.value % columns.value + 1}, row ${Math.floor(selectedIndex.value / columns.value) + 1}`);
const filteredGroups = computed(() => {
  const query = enemyFilter.value.trim().toLocaleLowerCase();
  return enemyGroups.map((group) => ({
    ...group,
    units: group.units.filter((unit) => !query || `${unit.name} ${unit.id} ${unit.variants || ''} ${group.label}`.toLocaleLowerCase().includes(query)),
  })).filter(({ units }) => units.length);
});
const terrainStyle = computed(() => ({
  '--columns': columns.value,
  gridTemplateColumns: `repeat(${columns.value}, ${tileSize}px)`,
}));
function cellKey(index) { return `${index % columns.value}:${Math.floor(index / columns.value)}`; }
function unitAt(index) { return enemyGroups.flatMap(({ units }) => units).find(({ id }) => id === markers.value[cellKey(index)]); }
function cellLabel(index) {
  const unit = unitAt(index);
  return `${selectedIndex.value === index ? 'Selected ' : ''}column ${index % columns.value + 1}, row ${Math.floor(index / columns.value) + 1}${unit ? `: ${unit.name}` : ': empty'}; choose enemy`;
}
function cellTitle(index) {
  const unit = unitAt(index);
  return `${unit ? `${unit.name} · ` : ''}Column ${index % columns.value + 1}, row ${Math.floor(index / columns.value) + 1}`;
}
function openPicker(index) {
  selectedIndex.value = index;
  enemyFilter.value = '';
  pickerOpen.value = true;
}
function placeEnemy(unit) {
  markers.value[cellKey(selectedIndex.value)] = unit.id;
  pickerOpen.value = false;
}
function clearSquare() {
  delete markers.value[cellKey(selectedIndex.value)];
  pickerOpen.value = false;
}
function updateViewport() {
  viewport.value = { width: window.innerWidth, height: window.innerHeight };
}

watch(pickerOpen, (open) => {
  const dialog = pickerDialog.value;
  if (!dialog) return;
  if (open && !dialog.open) dialog.showModal();
  else if (!open && dialog.open) dialog.close();
});

onMounted(() => {
  updateViewport();
  window.addEventListener('resize', updateViewport);
  fetch('/api/enemy-sprites.json', { cache: 'no-store' })
    .then((response) => {
      if (!response.ok) throw new Error(`Enemy sprite request failed (${response.status}).`);
      return response.json();
    })
    .then((result) => { sprites.value = result; })
    .catch((error) => console.error('Could not load enemy sprites:', error))
    .finally(() => { spritesLoading.value = false; });
});
onBeforeUnmount(() => window.removeEventListener('resize', updateViewport));
</script>

<style scoped>
.checkerboard-page {
  position: fixed;
  z-index: 0;
  inset: 0;
  width: 100vw;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  background: #405134;
}
.checkerboard-terrain {
  position: absolute;
  inset: 0 auto auto 0;
  display: grid;
  grid-auto-rows: 64px;
  width: max-content;
  height: max-content;
}
.checkerboard-tile { position: relative; width: 64px; height: 64px; overflow: hidden; }
.checkerboard-grid {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image:
    linear-gradient(to right, #e1f1cf70 1px, transparent 1px calc(100% - 1px), #101611b3 calc(100% - 1px)),
    linear-gradient(to bottom, #e1f1cf70 1px, transparent 1px calc(100% - 1px), #101611b3 calc(100% - 1px));
  background-size: 64px 64px;
}
.checkerboard-markers {
  position: absolute;
  inset: 0 auto auto 0;
  display: grid;
  grid-auto-rows: 64px;
  width: max-content;
  height: max-content;
}
.checkerboard-cell {
  display: grid;
  width: 64px;
  height: 64px;
  place-items: center;
  padding: 0;
  border: 0;
  color: inherit;
  background: transparent;
  cursor: pointer;
}
.checkerboard-cell:hover { background: #a8ef6b25; }
.checkerboard-cell:focus-visible { outline: 2px solid #a8ef6b; outline-offset: -3px; }
.checkerboard-cell :deep(.enemy-portrait) { width: 62px; height: 62px; overflow: visible; }
.checkerboard-cell :deep(.enemy-portrait img),
.checkerboard-cell :deep(.enemy-portrait canvas) { width: 56px; height: 56px; }
.enemy-picker-dialog {
  width: min(900px, calc(100vw - 24px));
  max-width: none;
  max-height: min(88dvh, 900px);
  padding: 0;
  overflow: hidden;
  border: 1px solid #647b65;
  border-radius: 12px;
  color: #e3eee3;
  background: #152019;
  box-shadow: 0 18px 70px #000b;
}
.enemy-picker-dialog::backdrop { background: #050a06c9; }
.enemy-picker { display: grid; max-height: min(88dvh, 900px); grid-template-rows: auto auto minmax(0, 1fr) auto; }
.enemy-picker-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 16px 18px 10px; }
.enemy-picker-header h1 { margin: 0; font-size: 1.25rem; }
.enemy-picker-header p { margin: 3px 0 0; color: #b9c9ba; font-size: .9rem; }
.enemy-picker-close { width: 38px; height: 38px; border: 1px solid #46594a; border-radius: 8px; color: #e3eee3; background: #202e24; font-size: 1.5rem; cursor: pointer; }
.enemy-picker-search { display: grid; gap: 5px; padding: 0 18px 12px; color: #c0d0c2; font-size: .82rem; }
.enemy-picker-search input { min-height: 40px; padding: 8px 10px; border: 1px solid #4b604f; border-radius: 7px; color: #edf5ed; background: #202d24; font: inherit; }
.enemy-picker-search input::placeholder { color: #aab8ab; }
.enemy-picker-roster { min-height: 0; padding: 0 18px 14px; overflow: auto; }
.enemy-picker-group { min-width: 0; padding-bottom: 14px; }
.enemy-picker-group h2 { margin: 2px 0 8px; color: #a7e19a; font-size: .95rem; }
.enemy-picker-options { display: grid; grid-template-columns: repeat(auto-fill, minmax(128px, 1fr)); gap: 7px; }
.enemy-picker-option { display: grid; min-width: 0; min-height: 110px; justify-items: center; align-content: center; gap: 3px; padding: 6px; border: 1px solid #3b4c3e; border-radius: 8px; color: #e3eee3; background: #202d24; cursor: pointer; }
.enemy-picker-option:hover,.enemy-picker-option[aria-pressed='true'] { border-color: #9bd589; background: #2c4632; }
.enemy-picker-option :deep(.enemy-portrait) { width: 68px; height: 68px; }
.enemy-picker-option :deep(.enemy-portrait img),.enemy-picker-option :deep(.enemy-portrait canvas) { width: 64px; height: 64px; }
.enemy-picker-option > span:last-child { overflow: hidden; max-width: 100%; font-size: .8rem; text-align: center; text-overflow: ellipsis; white-space: nowrap; }
.enemy-picker-status { margin: 0; padding: 18px; color: #c0d0c2; }
.enemy-picker-footer { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 18px; border-top: 1px solid #344337; background: #17221a; }
.enemy-picker-footer button { min-height: 40px; padding: 7px 12px; border: 1px solid #708772; border-radius: 7px; color: #e7f2e5; background: #273a2c; font: inherit; font-weight: 650; cursor: pointer; }
.enemy-picker-footer .enemy-picker-remove { border-color: #805c51; color: #ffd4c5; background: #402a24; }
@media (max-width: 520px) {
  .enemy-picker-options { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .enemy-picker-option { min-height: 102px; }
}
</style>
