<template>
  <main class="replay-page" aria-label="Local game replay">
    <header class="replay-toolbar">
      <div class="replay-title"><strong>Replay</strong><span v-if="capture">Local capture · {{ capture.label }}</span></div>
      <label><span>Capture</span><select v-model="selectedCapture" @change="loadCapture"><option v-for="entry in captures" :key="entry.id" :value="entry.id">{{ entry.label }} · {{ formatBytes(entry.bytes) }}</option></select></label>
      <label><span>Map</span><select v-model="selectedMap" @change="loadMap"><option v-for="entry in maps" :key="entry.id" :value="entry.id">{{ entry.enabled ? '' : 'Disabled · ' }}{{ entry.name }} ({{ entry.id }})</option></select></label>
      <label><span>Floor</span><select v-model.number="floor"><option v-for="number in map?.layers || 0" :key="number" :value="number">Floor {{ number }}</option></select></label>
      <span v-if="error" class="replay-error" role="alert">{{ error }}</span>
    </header>

    <section ref="viewport" class="replay-viewport" aria-label="Replay map" @pointerdown="startPan" @pointermove="movePan" @pointerup="endPan" @pointercancel="endPan" @wheel.prevent="zoomMap">
      <canvas ref="canvas" aria-label="Map terrain with recorded unit positions"></canvas>
      <div v-if="!map && !error" class="replay-loading">Loading map…</div>
      <div class="replay-map-caption" v-if="map">{{ map.name }} · Floor {{ floor }} · {{ map.width }} × {{ map.height }} tiles</div>
      <div class="replay-zoom"><button type="button" aria-label="Zoom in" @click="setZoom(1.25)">+</button><button type="button" aria-label="Zoom out" @click="setZoom(0.8)">−</button><button type="button" @click="resetView">Fit</button></div>
    </section>

    <footer class="replay-controls">
      <div class="replay-buttons">
        <button type="button" :disabled="!timeline.length" @click="seek(0)" aria-label="Go to start">|◀</button>
        <button type="button" :disabled="!timeline.length" @click="step(-1)" aria-label="Step backward">◀|</button>
        <button type="button" :disabled="!timeline.length" class="replay-play" @click="playing = !playing">{{ playing ? 'Pause' : 'Play' }}</button>
        <button type="button" :disabled="!timeline.length" @click="step(1)" aria-label="Step forward">|▶</button>
        <button type="button" :disabled="!timeline.length" @click="seek(duration)" aria-label="Go to end">▶|</button>
        <label class="replay-speed"><span>Speed</span><select v-model.number="speed"><option :value="0.25">¼×</option><option :value="0.5">½×</option><option :value="1">1×</option><option :value="2">2×</option><option :value="4">4×</option></select></label>
      </div>
      <input class="replay-scrubber" type="range" min="0" :max="duration || 1" step="50" v-model.number="position" aria-label="Replay position" @change="seek(position)" />
      <div class="replay-clock"><span>{{ formatTime(position) }} / {{ formatTime(duration) }}</span><span>{{ visibleCount }} visible units</span></div>
      <p>Playback shows units the client received in this capture. It runs on this computer only.</p>
    </footer>
  </main>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';

defineProps({ fullScreen: Boolean });

const canvas = ref(null);
const viewport = ref(null);
const captures = ref([]);
const maps = ref([]);
const selectedCapture = ref('');
const selectedMap = ref('LV376');
const floor = ref(1);
const zoom = ref(1);
const pan = ref({ x: 0, y: 0 });
const speed = ref(1);
const position = ref(0);
const playing = ref(false);
const map = ref(null);
const terrain = ref(null);
const timeline = ref([]);
const entities = ref(new Map());
const error = ref('');
let frame = null;
let previousFrame = 0;
let resizeObserver;
let cursor = 0;
let terrainLayer = null;
let drag = null;
const visibleCount = computed(() => [...entities.value.values()].filter((entity) => entity.layer === floor.value && entity.x != null && entity.y != null).length);
const duration = computed(() => timeline.value.length ? timeline.value[timeline.value.length - 1][0] : 0);
const capture = computed(() => captures.value.find((entry) => entry.id === selectedCapture.value));

function terrainKind(entry) {
  const def = entry?.def || '';
  if (!entry || /^(?:Turf\.OpenSpace|Turf\.Closed\.Cordon)(?:\.|$)/i.test(def)) return 'void';
  if (/^Turf\.Closed\./i.test(def)) return 'wall';
  if (/^Turf\.Open\..*(?:River|Water)/i.test(def)) return 'water';
  if (/^Turf\.Open\..*HotLava/i.test(def)) return 'lava';
  if (/\.(?:RampTop|RampBottom|Stairs)(?:\.|$)/i.test(def)) return 'stairs';
  if (/\.(?:Street|Road|Asphalt)(?:\.|$)/i.test(def)) return 'road';
  if (entry.digging === 'pickaxe') return 'rock';
  if (entry.digging === 'trenchable' || /\.(?:Dirt|Mud|Sand\w*)(?:\.|$)/i.test(def)) return 'dirt';
  return 'floor';
}

function terrainColor(entry) {
  const kind = terrainKind(entry);
  const def = entry?.def || '';
  if (/^Turf\.Open\.(?:AutoTurf\.StrataGrass|VineFloor)(?:\.|$)/i.test(def)) return /\.Layer0Mud/i.test(def) ? '#596341' : '#4b673a';
  return ({ void: '#101811', wall: '#758477', water: '#3979bd', lava: '#bc4739', stairs: '#8c8a70', road: '#565a5a', rock: '#a38456', dirt: '#92704c', floor: '#465649' })[kind];
}

async function loadMap() {
  error.value = '';
  try {
    const base = `/api/maps/${selectedMap.value}`;
    const [detailsResponse, terrainResponse] = await Promise.all([fetch(`${base}.json`), fetch(`${base}.terrain.bin`)]);
    if (!detailsResponse.ok || !terrainResponse.ok) throw new Error('Map terrain could not be loaded.');
    const details = await detailsResponse.json();
    map.value = details;
    terrain.value = new Uint16Array(await terrainResponse.arrayBuffer());
    floor.value = Math.min(floor.value, details.layers) || 1;
    buildTerrainLayer();
    await nextTick();
    draw();
  } catch (cause) { error.value = cause.message; }
}

async function loadCapture() {
  if (!selectedCapture.value) return;
  playing.value = false;
  error.value = '';
  try {
    const response = await fetch(`/api/replay/${selectedCapture.value}.json`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Capture could not be loaded.');
    const start = data.start || 0;
    timeline.value = (data.events || []).map((entry) => [entry[0] - start, ...entry.slice(1)]);
    position.value = 0;
    cursor = 0;
    updateEntities(0);
  } catch (cause) { error.value = cause.message; }
}

function updateEntities(target) {
  if (target < position.value) { entities.value = new Map(); cursor = 0; }
  while (cursor < timeline.value.length && timeline.value[cursor][0] <= target) {
    const [, action, id, layer, x, y, definition, facing, visualState] = timeline.value[cursor++];
    if (action === 2) { entities.value.delete(id); continue; }
    const previous = entities.value.get(id);
    if (action === 3) {
      if (previous) entities.value.set(id, { ...previous, definition });
      continue;
    }
    if (x == null || y == null) continue;
    entities.value.set(id, { id, layer, x, y, definition: definition || previous?.definition || 'Unit', facing: facing ?? previous?.facing ?? 0, visualState: visualState ?? previous?.visualState ?? 0 });
  }
  position.value = Math.max(0, Math.min(target, duration.value));
  draw();
}

function seek(value) { updateEntities(Number(value) || 0); }
function step(direction) {
  const index = timeline.value.findIndex((event) => event[0] > position.value + (direction < 0 ? -1 : 0));
  if (direction > 0) seek(index < 0 ? duration.value : timeline.value[index][0]);
  else {
    let prior = 0;
    for (const event of timeline.value) { if (event[0] >= position.value) break; prior = event[0]; }
    seek(prior);
  }
}

function draw() {
  const element = canvas.value;
  const area = viewport.value;
  if (!element || !area || !map.value || !terrain.value) return;
  const width = area.clientWidth, height = area.clientHeight;
  const ratio = window.devicePixelRatio || 1;
  element.width = Math.round(width * ratio); element.height = Math.round(height * ratio);
  const context = element.getContext('2d');
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.imageSmoothingEnabled = false;
  context.fillStyle = '#0c120d'; context.fillRect(0, 0, width, height);
  const scale = Math.max(1, Math.min(14, (width - 36) / map.value.width, (height - 40) / map.value.height)) * zoom.value;
  const mapWidth = map.value.width * scale, mapHeight = map.value.height * scale;
  const left = Math.round((width - mapWidth) / 2 + pan.value.x), top = Math.round((height - mapHeight) / 2 + pan.value.y);
  if (!terrainLayer) buildTerrainLayer();
  if (terrainLayer) context.drawImage(terrainLayer, left, top, mapWidth, mapHeight);
  if (scale >= 5) {
    context.strokeStyle = `rgb(210 230 202 / ${scale > 8 ? 0.2 : 0.12})`; context.lineWidth = 1;
    context.beginPath();
    for (let x = 0; x <= map.value.width; x++) { const px = left + x * scale + 0.5; context.moveTo(px, top); context.lineTo(px, top + mapHeight); }
    for (let y = 0; y <= map.value.height; y++) { const py = top + y * scale + 0.5; context.moveTo(left, py); context.lineTo(left + mapWidth, py); }
    context.stroke();
  }
  const markerSize = Math.max(3, Math.min(12, scale * 0.68));
  for (const unit of entities.value.values()) {
    if (unit.layer !== floor.value || unit.x < 0 || unit.y < 0 || unit.x >= map.value.width || unit.y >= map.value.height) continue;
    const x = left + (unit.x + 0.5) * scale, y = top + (unit.y + 0.5) * scale;
    context.beginPath(); context.arc(x, y, markerSize, 0, Math.PI * 2);
    context.fillStyle = /PAVN|Pavn|Enemy/i.test(unit.definition) ? '#ef9e63' : '#7fe5aa';
    context.strokeStyle = '#0b120c'; context.lineWidth = 2; context.fill(); context.stroke();
    if (scale >= 9) {
      context.fillStyle = '#f1f8ee'; context.font = '11px sans-serif'; context.textAlign = 'left';
      context.fillText(unit.definition.replace(/^(?:Character\.|Mob\.|Enemy\.)/, '').slice(0, 18), x + markerSize + 3, y + 4);
    }
  }
}

function buildTerrainLayer() {
  if (!map.value || !terrain.value) return;
  const layer = document.createElement('canvas');
  layer.width = map.value.width; layer.height = map.value.height;
  const context = layer.getContext('2d');
  const image = context.createImageData(map.value.width, map.value.height);
  const colors = map.value.terrainPalette.map((entry) => {
    const value = Number.parseInt(terrainColor(entry).slice(1), 16);
    return [value >> 16, (value >> 8) & 255, value & 255, terrainKind(entry) === 'void' ? 0 : 255];
  });
  const offset = (floor.value - 1) * map.value.width * map.value.height;
  for (let index = 0; index < map.value.width * map.value.height; index++) {
    const color = colors[terrain.value[offset + index]] || [16, 24, 17, 255];
    image.data.set(color, index * 4);
  }
  context.putImageData(image, 0, 0);
  terrainLayer = layer;
}

function formatTime(milliseconds) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
function formatBytes(bytes) { return bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${(bytes / 1e6).toFixed(0)} MB`; }
function setZoom(multiplier) { zoom.value = Math.max(1, Math.min(8, zoom.value * multiplier)); draw(); }
function resetView() { zoom.value = 1; pan.value = { x: 0, y: 0 }; draw(); }
function zoomMap(event) { setZoom(event.deltaY < 0 ? 1.15 : 0.87); }
function startPan(event) {
  if (event.target.closest('.replay-zoom')) return;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, panX: pan.value.x, panY: pan.value.y };
  viewport.value?.setPointerCapture(event.pointerId);
}
function movePan(event) {
  if (!drag || drag.id !== event.pointerId) return;
  pan.value = { x: drag.panX + event.clientX - drag.x, y: drag.panY + event.clientY - drag.y };
  draw();
}
function endPan(event) { if (drag?.id === event.pointerId) drag = null; }

function animate(now) {
  if (playing.value) {
    if (previousFrame) {
      const next = position.value + (now - previousFrame) * speed.value;
      if (next >= duration.value) { seek(duration.value); playing.value = false; }
      else updateEntities(next);
    }
    previousFrame = now;
  } else previousFrame = 0;
  frame = requestAnimationFrame(animate);
}

watch(floor, () => { buildTerrainLayer(); draw(); });
onMounted(async () => {
  try {
    const [captureResponse, mapsResponse] = await Promise.all([fetch('/api/replay/captures.json'), fetch('/api/map-index.json')]);
    if (!captureResponse.ok) throw new Error('No local replay capture service is available.');
    captures.value = await captureResponse.json();
    maps.value = (await mapsResponse.json()).filter((entry) => entry.enabled);
    if (maps.value.some((entry) => entry.id === selectedMap.value)) selectedMap.value = 'LV376';
    else selectedMap.value = maps.value[0]?.id || '';
    selectedCapture.value = captures.value[0]?.id || '';
    if (!captures.value.length) error.value = 'No decoded .jsonl captures were found in packet-log/captures.';
    await Promise.all([loadMap(), loadCapture()]);
  } catch (cause) { error.value = cause.message; }
  resizeObserver = new ResizeObserver(draw); if (viewport.value) resizeObserver.observe(viewport.value);
  frame = requestAnimationFrame(animate);
});
onBeforeUnmount(() => { if (frame) cancelAnimationFrame(frame); resizeObserver?.disconnect(); });
</script>

<style scoped>
.replay-page { position: fixed; z-index: 1000; inset: 0; display: grid; grid-template-rows: auto minmax(0, 1fr) auto; overflow: hidden; color: #eaf2e8; background: #0c120d; }
.replay-toolbar { display: flex; align-items: end; flex-wrap: wrap; gap: 10px; padding: 10px 14px; border-bottom: 1px solid #3e5440; background: #152018; }
.replay-title { display: grid; align-self: center; gap: 2px; min-width: 150px; margin-right: auto; }
.replay-title strong { color: #b7eba8; font-size: 1.12rem; }
.replay-title span,.replay-toolbar label > span,.replay-clock,.replay-controls p { color: #afc0ae; font-size: .78rem; }
.replay-toolbar label { display: grid; gap: 3px; min-width: 110px; }
.replay-toolbar select,.replay-speed select { max-width: min(38vw, 300px); min-height: 36px; padding: 5px 8px; border: 1px solid #4b614e; border-radius: 6px; color: #f0f5ed; background: #202d23; font: inherit; }
.replay-error { align-self: center; color: #ffbf9f; }
.replay-viewport { position: relative; min-height: 0; overflow: hidden; touch-action: none; cursor: grab; }
.replay-viewport:active { cursor: grabbing; }
.replay-viewport canvas { display: block; width: 100%; height: 100%; }
.replay-loading { position: absolute; inset: 50% auto auto 50%; transform: translate(-50%, -50%); color: #c9d8c5; }
.replay-map-caption { position: absolute; top: 8px; left: 10px; padding: 5px 8px; border: 1px solid #435645; border-radius: 5px; color: #d9e6d5; background: #101911df; font-size: .78rem; }
.replay-zoom { position: absolute; right: 10px; bottom: 10px; display: flex; gap: 5px; }
.replay-zoom button { min-width: 38px; min-height: 36px; border: 1px solid #576e58; border-radius: 6px; color: #eef5eb; background: #142018e8; font: inherit; cursor: pointer; }
.replay-controls { display: grid; gap: 7px; padding: 9px 14px max(9px, env(safe-area-inset-bottom)); border-top: 1px solid #3e5440; background: #152018; }
.replay-buttons { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
.replay-buttons button { min-width: 42px; min-height: 36px; padding: 5px 10px; border: 1px solid #536c55; border-radius: 6px; color: #eff5ec; background: #253529; font: inherit; cursor: pointer; }
.replay-buttons button:disabled { opacity: .45; cursor: default; }
.replay-buttons .replay-play { min-width: 76px; color: #122116; background: #a8e99a; border-color: #a8e99a; font-weight: 700; }
.replay-speed { display: flex; align-items: center; gap: 6px; margin-left: 5px; color: #b8c9b5; font-size: .8rem; }
.replay-speed select { min-height: 34px; }
.replay-scrubber { width: 100%; accent-color: #a8e99a; }
.replay-clock { display: flex; justify-content: space-between; gap: 8px; }
.replay-controls p { margin: 0; }
@media (max-width: 600px) {
  .replay-toolbar { align-items: stretch; gap: 7px; padding: 8px; }
  .replay-title { width: 100%; min-width: 0; }
  .replay-toolbar label { flex: 1 1 30%; min-width: 0; }
  .replay-toolbar select { max-width: 100%; font-size: .78rem; }
  .replay-controls { padding-inline: 8px; }
}
</style>
