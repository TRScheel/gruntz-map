<template>
  <main class="replay-page" aria-label="Local game replay">
    <header class="replay-toolbar">
      <div class="replay-title"><strong>Replay</strong><span v-if="capture">Local capture · {{ capture.label }}</span></div>
      <label><span>Capture</span><select v-model="selectedCapture" @change="loadCapture"><option v-for="entry in captures" :key="entry.id" :value="entry.id">{{ entry.label }} · {{ formatBytes(entry.bytes) }}</option></select></label>
      <span v-if="map" class="replay-map-source">Map · {{ map.name }}{{ activeMapAssignment?.source === 'world fingerprint' ? ' (inferred from captured map assets)' : ' (from capture)' }}</span>
      <label><span>Floor</span><select v-model.number="floor"><option v-for="number in map?.layers || 0" :key="number" :value="number">Floor {{ number }}</option></select></label>
      <span v-if="error" class="replay-error" role="alert">{{ error }}</span>
    </header>

    <section ref="viewport" class="replay-viewport" :class="{ targeting }" aria-label="Replay map" @pointerdown="startPan" @pointermove="movePan" @pointerup="endPan" @pointercancel="endPan" @wheel.prevent="zoomMap">
      <canvas ref="canvas" aria-label="Map terrain with recorded unit positions"></canvas>
      <div v-if="!map && !error" class="replay-loading">Loading map…</div>
      <div class="replay-map-caption" v-if="map">{{ map.name }} · Floor {{ floor }} · {{ map.width }} × {{ map.height }} tiles</div>
      <div class="replay-legend" aria-label="Unit marker legend"><span><i class="player-dot"></i>You</span><span><i class="friendly-dot"></i>Friendly</span><span><i class="enemy-dot"></i>Enemy</span></div>
      <div class="replay-map-tools">
        <button type="button" class="replay-map-tool" :class="{ active: panMode }" :aria-pressed="panMode" aria-label="Pan map" title="Pan map" @pointerdown.stop @click="togglePanMode"><q-icon name="pan_tool" /></button>
        <button type="button" class="replay-map-tool" :class="{ active: followPlayer }" :aria-pressed="followPlayer" :disabled="ownCharacter == null" aria-label="Center on player and follow" :title="followPlayer ? 'Stop following player' : 'Center on player and follow'" @pointerdown.stop @click="toggleFollow"><q-icon name="my_location" /></button>
        <button type="button" class="replay-map-tool" :class="{ active: targeting }" :aria-pressed="targeting" aria-label="Inspect tile events" :title="targeting ? 'Cancel tile selection' : 'Inspect events at a tile'" @pointerdown.stop @click="toggleTargeting"><q-icon name="ads_click" /></button>
        <button type="button" class="replay-map-tool" aria-label="Zoom in" title="Zoom in" @pointerdown.stop @click="setZoom(1.25)"><q-icon name="add" /></button>
        <button type="button" class="replay-map-tool" aria-label="Zoom out" title="Zoom out" @pointerdown.stop @click="setZoom(0.8)"><q-icon name="remove" /></button>
        <button type="button" class="replay-map-tool fit-tool" aria-label="Fit map" title="Fit map" @pointerdown.stop @click="resetView"><q-icon name="fit_screen" /></button>
      </div>
      <div v-if="targeting" class="replay-target-hint">Choose a tile to inspect its events from the previous 30 seconds.</div>
      <section v-if="targetTile" class="replay-tile-inspector" aria-live="polite">
        <header><strong>Tile {{ targetTile.x }}, {{ targetTile.y }} · Floor {{ targetTile.floor }}</strong><button type="button" aria-label="Clear selected tile" @click="clearTarget">×</button></header>
        <p v-if="targetLoading">Loading recent events…</p>
        <p v-else-if="!targetEvents.length">No decoded events at this tile in the previous 30 seconds.</p>
        <ol v-else><li v-for="(entry, index) in targetEvents" :key="`${entry[0]}-${entry[1]}-${index}`"><time>{{ formatTime(targetAt - entry[0]) }} ago</time><strong>{{ eventTypes[entry[1]] || 'Event' }}</strong><span v-if="entry[6]">{{ entry[6] }}</span></li></ol>
      </section>
    </section>

    <aside v-if="showLog" class="replay-log" aria-label="Recorded event log">
      <header class="replay-log-header">
        <div><strong>Recorded events</strong><span>{{ logWindowLabel }} · {{ filteredLog.length.toLocaleString() }} matches / {{ windowEventCount.toLocaleString() }} events</span></div>
        <button type="button" aria-label="Close event log" @click="showLog = false">×</button>
      </header>
      <div class="replay-log-navigation">
        <button type="button" :disabled="logWindowFrom <= 0" @click="loadEventWindow(Math.max(0, logWindowFrom - 10_000))">← Earlier 10s</button>
        <button type="button" :disabled="logWindowFrom + 10_000 >= duration" @click="loadEventWindow(logWindowFrom + 10_000)">Later 10s →</button>
      </div>
      <div class="replay-log-filters">
        <input v-model.trim="logSearch" type="search" placeholder="Filter events or details" aria-label="Filter event log" />
        <select v-model.number="selectedEventType" aria-label="Event type"><option :value="-1">All event types</option><option v-for="(name, index) in eventTypes" :key="name" :value="index">{{ name }}</option></select>
      </div>
      <div class="replay-log-content">
        <details v-if="selectedEvent" class="replay-event-detail" open>
          <summary>{{ detailLoading ? 'Loading full decoded event…' : 'Full decoded event details' }}</summary>
          <pre v-if="selectedEventDetails">{{ JSON.stringify(selectedEventDetails.event, null, 2) }}</pre>
          <p v-else-if="!detailLoading">This network message has no decoded event body.</p>
        </details>
        <p v-if="logLoading" class="replay-log-status">Reading capture events…</p>
        <p v-else-if="!filteredLog.length" class="replay-log-status">No events in this window match.</p>
        <div v-else class="replay-log-list">
          <button v-for="entry in displayedLog" :key="entry.key" class="replay-log-entry" type="button" @click="inspectEvent(entry.event)">
            <time>{{ formatTime(entry.event[0]) }}</time><strong>{{ eventTypes[entry.event[1]] || 'Event' }}</strong>
            <span v-if="entry.event[2]">Unit {{ entry.event[2] }}</span>
            <span v-if="entry.event[3] != null && entry.event[4] != null">Floor {{ entry.event[3] + 1 }} · {{ entry.event[4] }}, {{ entry.event[5] }}</span>
            <span v-if="entry.event[6]" class="replay-log-detail">{{ entry.event[6] }}</span>
          </button>
          <button v-if="displayedLog.length < filteredLog.length" class="replay-log-more" type="button" @click="logLimit += 250">Show 250 older events</button>
        </div>
      </div>
    </aside>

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
      <div class="replay-clock"><span>{{ formatTime(position) }} / {{ formatTime(duration) }}</span><span>{{ visibleCount }} visible units · {{ logTotal.toLocaleString() }} decoded events</span></div>
      <div class="replay-control-footer"><p>Playback shows decoded events and units received by this client. Capture data stays on this computer.</p><button type="button" class="replay-log-toggle" :aria-pressed="showLog" @click="showLog = !showLog">{{ showLog ? 'Hide event log' : 'Show event log' }}</button></div>
    </footer>
  </main>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';

defineProps({ fullScreen: Boolean });

const canvas = ref(null);
const viewport = ref(null);
const captures = ref([]);
const selectedCapture = ref('');
const mapAssignments = ref([]);
const ownCharacter = ref(null);
const floor = ref(1);
const zoom = ref(1);
const pan = ref({ x: 0, y: 0 });
const speed = ref(1);
const position = ref(0);
const playing = ref(false);
const panMode = ref(true);
const followPlayer = ref(false);
const targeting = ref(false);
const targetTile = ref(null);
const targetEvents = ref([]);
const targetAt = ref(0);
const targetLoading = ref(false);
const showLog = ref(true);
const map = ref(null);
const loadedMapId = ref('');
const loadingMapId = ref('');
const terrain = ref(null);
const timeline = ref([]);
const logWindow = ref([]);
const iconEvents = ref([]);
const eventTypes = ref([]);
const logWindowFrom = ref(-1);
const logWindowTo = ref(0);
const logTotal = ref(0);
const windowEventCount = ref(0);
const logLoading = ref(false);
const logSearch = ref('');
const selectedEventType = ref(-1);
const logLimit = ref(250);
const selectedEvent = ref(null);
const selectedEventDetails = ref(null);
const detailLoading = ref(false);
const entities = ref(new Map());
const error = ref('');
let frame = null;
let previousFrame = 0;
let resizeObserver;
let cursor = 0;
let terrainLayer = null;
let drag = null;
let logRequest = 0;
let detailRequest = 0;
let mapLoadToken = 0;
let iconWindowStart = -1;
let targetRequest = 0;
const visibleCount = computed(() => [...entities.value.values()].filter((entity) => entity.layer === floor.value - 1 && entity.x != null && entity.y != null).length);
const captureDuration = ref(0);
const duration = computed(() => Math.max(captureDuration.value, timeline.value.length ? timeline.value[timeline.value.length - 1][0] : 0));
const capture = computed(() => captures.value.find((entry) => entry.id === selectedCapture.value));
const activeMapAssignment = computed(() => {
  const assignments = mapAssignments.value;
  if (!assignments.length) return null;
  let active = assignments[0];
  for (const assignment of assignments) {
    if (assignment.at > position.value) break;
    active = assignment;
  }
  return active;
});
const activeMapId = computed(() => activeMapAssignment.value?.mapId || '');
const logWindowLabel = computed(() => `${formatTime(logWindowFrom.value)}–${formatTime(logWindowTo.value)}`);
const filteredLog = computed(() => {
  const search = logSearch.value.toLowerCase();
  return logWindow.value.map((event, index) => ({ event, key: `${event[0]}-${event[1]}-${event[2]}-${index}` }))
    .filter(({ event }) => (selectedEventType.value < 0 || event[1] === selectedEventType.value)
      && (!search || `${eventTypes.value[event[1]] || ''} ${event[2]} ${event[6] || ''} ${event[4]} ${event[5]}`.toLowerCase().includes(search)));
});
const displayedLog = computed(() => filteredLog.value.slice(-logLimit.value).reverse());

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

async function loadMap(mapId) {
  if (!mapId || (mapId === loadedMapId.value && !loadingMapId.value) || mapId === loadingMapId.value) return;
  const requestId = ++mapLoadToken;
  loadingMapId.value = mapId;
  error.value = '';
  try {
    const base = `/api/maps/${mapId}`;
    const [detailsResponse, terrainResponse] = await Promise.all([fetch(`${base}.json`), fetch(`${base}.terrain.bin`)]);
    if (!detailsResponse.ok || !terrainResponse.ok) throw new Error('Map terrain could not be loaded.');
    if (requestId !== mapLoadToken) return;
    const details = await detailsResponse.json();
    const terrainBytes = await terrainResponse.arrayBuffer();
    if (requestId !== mapLoadToken) return;
    map.value = details;
    loadedMapId.value = mapId;
    terrain.value = new Uint16Array(terrainBytes);
    floor.value = Math.min(floor.value, details.layers) || 1;
    buildTerrainLayer();
    await nextTick();
    draw();
  } catch (cause) { error.value = cause.message; }
  finally { if (requestId === mapLoadToken) loadingMapId.value = ''; }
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
    captureDuration.value = data.durationMs || 0;
    logTotal.value = data.eventCount || 0;
    eventTypes.value = data.eventTypes || [];
    mapAssignments.value = data.mapAssignments || [];
    ownCharacter.value = data.ownCharacter ?? null;
    logWindow.value = [];
    iconEvents.value = [];
    iconWindowStart = -1;
    targetTile.value = null;
    targetEvents.value = [];
    targetRequest++;
    logWindowFrom.value = -1;
    logWindowTo.value = 0;
    logLimit.value = 250;
    selectedEvent.value = null;
    selectedEventDetails.value = null;
    cursor = 0;
    const playerStart = timeline.value.find((event) => event[2] === ownCharacter.value && event[3] != null);
    position.value = 0;
    updateEntities(playerStart?.[0] ?? 0);
    if (playerStart) floor.value = playerStart[3] + 1;
    await loadMap(activeMapId.value);
    if (!activeMapId.value) error.value = 'This capture has no decoded map assignment.';
    if (followPlayer.value) centerOnPlayer();
  } catch (cause) { error.value = cause.message; }
}

async function loadEventWindow(anchor) {
  if (!selectedCapture.value) return;
  const start = Math.max(0, Math.floor(Math.max(0, anchor) / 10_000) * 10_000);
  if (start === logWindowFrom.value) return;
  const requestId = ++logRequest;
  logLoading.value = true;
  try {
    const end = Math.min(duration.value, start + 10_000);
    const response = await fetch(`/api/replay/${selectedCapture.value}/events.json?from=${start}&to=${end}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Event log could not be loaded.');
    if (requestId !== logRequest) return;
    logWindow.value = data.events || [];
    eventTypes.value = data.eventTypes || eventTypes.value;
    logWindowFrom.value = data.from || 0;
    logWindowTo.value = data.to || end;
    windowEventCount.value = data.total ?? 0;
    logLimit.value = 250;
    draw();
    loadIconEvents(anchor);
  } catch (cause) {
    if (requestId === logRequest) error.value = cause.message;
  } finally {
    if (requestId === logRequest) logLoading.value = false;
  }
}

async function loadIconEvents(anchor) {
  if (!selectedCapture.value) return;
  const captureId = selectedCapture.value;
  const chunk = Math.floor(Math.max(0, anchor) / 10_000) * 10_000;
  if (chunk === iconWindowStart) return;
  iconWindowStart = chunk;
  const from = Math.max(0, chunk - 10_000);
  const to = Math.min(duration.value, chunk + 10_000);
  try {
    const response = await fetch(`/api/replay/${captureId}/events.json?from=${from}&to=${to}`);
    const data = await response.json();
    if (selectedCapture.value !== captureId || iconWindowStart !== chunk || !response.ok) return;
    iconEvents.value = data.events || [];
    draw();
  } catch { /* Event icons are supplementary; replay remains usable if this request fails. */ }
}

function ensureEventWindow(target) {
  if (target < logWindowFrom.value || target >= logWindowTo.value) loadEventWindow(target);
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
  ensureEventWindow(position.value);
  loadIconEvents(position.value);
  if (followPlayer.value) centerOnPlayer();
  draw();
}

function centerOnPlayer() {
  const player = entities.value.get(ownCharacter.value);
  if (!player || !map.value || !viewport.value) return;
  floor.value = player.layer + 1;
  const scale = Math.max(1, Math.min(14, (viewport.value.clientWidth - 36) / map.value.width, (viewport.value.clientHeight - 40) / map.value.height)) * zoom.value;
  pan.value = { x: (map.value.width / 2 - player.x - 0.5) * scale, y: (map.value.height / 2 - player.y - 0.5) * scale };
}

function toggleFollow() {
  followPlayer.value = !followPlayer.value;
  if (followPlayer.value) { targeting.value = false; panMode.value = false; centerOnPlayer(); draw(); }
}

function togglePanMode() {
  panMode.value = !panMode.value;
  if (panMode.value) { targeting.value = false; followPlayer.value = false; }
}

function toggleTargeting() {
  targeting.value = !targeting.value;
  if (targeting.value) { panMode.value = false; followPlayer.value = false; }
  targetTile.value = null;
  targetRequest++;
}

function clearTarget() { targetTile.value = null; targetEvents.value = []; targetRequest++; }

function inspectTile(clientX, clientY) {
  if (!targeting.value || !map.value || !viewport.value) return;
  const box = viewport.value.getBoundingClientRect();
  const width = viewport.value.clientWidth, height = viewport.value.clientHeight;
  const scale = Math.max(1, Math.min(14, (width - 36) / map.value.width, (height - 40) / map.value.height)) * zoom.value;
  const mapWidth = map.value.width * scale, mapHeight = map.value.height * scale;
  const left = Math.round((width - mapWidth) / 2 + pan.value.x), top = Math.round((height - mapHeight) / 2 + pan.value.y);
  const x = Math.floor((clientX - box.left - left) / scale), y = Math.floor((clientY - box.top - top) / scale);
  if (x < 0 || y < 0 || x >= map.value.width || y >= map.value.height) return;
  targetTile.value = { x, y, floor: floor.value };
  targetAt.value = position.value;
  loadTargetEvents();
}

async function loadTargetEvents() {
  if (!targetTile.value || !selectedCapture.value) return;
  const requestId = ++targetRequest;
  targetLoading.value = true;
  const from = Math.max(0, targetAt.value - 30_000);
  try {
    const response = await fetch(`/api/replay/${selectedCapture.value}/events.json?from=${from}&to=${targetAt.value}`);
    const data = await response.json();
    if (requestId !== targetRequest || !response.ok) return;
    targetEvents.value = (data.events || []).filter((event) => event[3] === targetTile.value.floor - 1 && event[4] === targetTile.value.x && event[5] === targetTile.value.y).reverse();
  } catch { targetEvents.value = []; }
  finally { if (requestId === targetRequest) targetLoading.value = false; }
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
  if (targetTile.value && targetTile.value.floor === floor.value) {
    const x = left + targetTile.value.x * scale, y = top + targetTile.value.y * scale;
    context.fillStyle = '#60ed8b22'; context.fillRect(x, y, scale, scale);
    context.strokeStyle = '#72f09a'; context.lineWidth = Math.max(2, scale * 0.1); context.strokeRect(x + 1, y + 1, scale - 2, scale - 2);
  }
  const markerSize = Math.max(3, Math.min(12, scale * 0.68));
  const eventsByTileAndTime = new Map();
  for (const event of iconEvents.value) {
    if (event[0] > position.value || event[0] < position.value - 10_000 || event[3] !== floor.value - 1
      || event[4] == null || event[5] == null || event[4] < 0 || event[5] < 0
      || event[4] >= map.value.width || event[5] >= map.value.height) continue;
    const kind = eventTypes.value[event[1]] || '';
    const key = `${event[3]}:${event[4]},${event[5]}:${event[0]}`;
    const previous = eventsByTileAndTime.get(key);
    if (!previous || eventPriority(kind) > eventPriority(eventTypes.value[previous[1]] || '')) eventsByTileAndTime.set(key, event);
  }
  for (const event of eventsByTileAndTime.values()) {
    const kind = eventTypes.value[event[1]] || '';
    const icon = eventIcon(kind);
    const age = position.value - event[0];
    const alpha = Math.max(0, 1 - age / 10_000);
    const x = left + (event[4] + 0.5) * scale, y = top + (event[5] + 0.5) * scale;
    const radius = Math.max(7, markerSize * 0.9);
    context.globalAlpha = alpha;
    context.beginPath(); context.arc(x, y, radius, 0, Math.PI * 2);
    context.fillStyle = icon.color; context.strokeStyle = '#0b120d'; context.lineWidth = 1.5; context.fill(); context.stroke();
    context.fillStyle = '#101711'; context.font = `bold ${Math.max(9, Math.min(15, radius * 1.4))}px sans-serif`;
    context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillText(icon.glyph, x, y + 0.5);
    context.globalAlpha = 1;
  }
  const unitsByTile = new Map();
  for (const unit of entities.value.values()) {
    if (unit.layer !== floor.value - 1 || unit.x < 0 || unit.y < 0 || unit.x >= map.value.width || unit.y >= map.value.height) continue;
    if (/Character\.Ghost/i.test(unit.definition)) continue;
    const key = `${unit.x},${unit.y}`;
    if (!unitsByTile.has(key)) unitsByTile.set(key, []);
    unitsByTile.get(key).push(unit);
  }
  for (const occupants of unitsByTile.values()) occupants.forEach((unit, index) => {
    const angle = occupants.length > 1 ? index * (Math.PI * 2 / occupants.length) : 0;
    const spread = occupants.length > 1 ? markerSize * 0.72 : 0;
    const x = left + (unit.x + 0.5) * scale + Math.cos(angle) * spread;
    const y = top + (unit.y + 0.5) * scale + Math.sin(angle) * spread;
    const enemy = /(?:\.(?:East|Zombie|Xeno|Anomaly|Pavn|PAVN)(?:\.|$)|^(?:Enemy|Mob)\.)/i.test(unit.definition);
    const color = unit.id === ownCharacter.value ? '#44ee87' : enemy ? '#ff6268' : '#62aaff';
    context.beginPath(); context.arc(x, y, markerSize + (unit.id === ownCharacter.value ? 1.5 : 0), 0, Math.PI * 2);
    context.fillStyle = color; context.strokeStyle = '#07100a'; context.lineWidth = Math.max(1.5, scale * 0.12); context.fill(); context.stroke();
    if (unit.id === ownCharacter.value) {
      context.beginPath(); context.arc(x, y, markerSize + 4, 0, Math.PI * 2);
      context.strokeStyle = '#44ee87'; context.globalAlpha = 0.75; context.lineWidth = 1.5; context.stroke(); context.globalAlpha = 1;
    }
    if (scale >= 9) {
      context.fillStyle = '#f1f8ee'; context.font = '11px sans-serif'; context.textAlign = 'left';
      context.fillText(unit.id === ownCharacter.value ? 'You' : unit.definition.replace(/^(?:Character\.|Mob\.|Enemy\.)/, '').slice(0, 18), x + markerSize + 3, y + 4);
    }
  });
  if (selectedEvent.value && selectedEvent.value[3] === floor.value - 1 && selectedEvent.value[4] != null && selectedEvent.value[5] != null) {
    const x = left + (selectedEvent.value[4] + 0.5) * scale, y = top + (selectedEvent.value[5] + 0.5) * scale;
    context.beginPath(); context.arc(x, y, Math.max(9, markerSize + 6), 0, Math.PI * 2);
    context.strokeStyle = '#fff19a'; context.lineWidth = 3; context.stroke();
  }
}

function inspectEvent(event) {
  playing.value = false;
  selectedEvent.value = event;
  selectedEventDetails.value = null;
  if (event[7] != null) loadEventDetail(event);
  if (event[3] != null && event[4] != null && event[5] != null && map.value && viewport.value) {
    floor.value = Math.max(1, Math.min(map.value.layers, event[3] + 1));
    const scale = Math.max(1, Math.min(14, (viewport.value.clientWidth - 36) / map.value.width, (viewport.value.clientHeight - 40) / map.value.height)) * zoom.value;
    pan.value = { x: (map.value.width / 2 - event[4] - 0.5) * scale, y: (map.value.height / 2 - event[5] - 0.5) * scale };
  }
  seek(event[0]);
}

async function loadEventDetail(event) {
  const requestId = ++detailRequest;
  detailLoading.value = true;
  try {
    const query = new URLSearchParams({ offset: String(event[7]), chunk: String(event[8]), event: String(event[9]) });
    const response = await fetch(`/api/replay/${selectedCapture.value}/event-detail.json?${query}`);
    const data = await response.json();
    if (response.ok && requestId === detailRequest) selectedEventDetails.value = data;
  } catch { /* The compact event row remains available if detail lookup fails. */ }
  finally { if (requestId === detailRequest) detailLoading.value = false; }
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
function eventPriority(kind) {
  if (/Explosion|Detonation|Mortar|Blast|Fire|Flame|Ignite|Cook.?off/i.test(kind)) return 100;
  if (/Gunshot|Shot|Bullet|Projectile|Attack|Melee|Bite|Acid|Spit/i.test(kind)) return 85;
  if (/Death|Died|Kill|Gib|Limb|Injury|Damage|Impact|Blood|Health|Suppression/i.test(kind)) return 70;
  if (/Door|Window|Barricade|Wall|Build|Break|Destroy/i.test(kind)) return 55;
  if (/Spawn|Despawn|Enter|Leave|Move|Step|Climb|Fall|Throw|Pickup|Drop/i.test(kind)) return 40;
  return 20;
}
function eventIcon(kind) {
  if (/Explosion|Detonation|Mortar|Blast/i.test(kind)) return { glyph: '✹', color: '#ff795f' };
  if (/Fire|Flame|Ignite|Cook.?off/i.test(kind)) return { glyph: '♨', color: '#ff9a50' };
  if (/Gunshot|Shot|Bullet|Projectile|Attack|Melee|Bite|Acid|Spit/i.test(kind)) return { glyph: '↯', color: '#ffd15f' };
  if (/Death|Died|Kill|Gib|Limb|Injury|Damage|Impact|Blood|Health|Suppression/i.test(kind)) return { glyph: '✚', color: '#ff6d7a' };
  if (/Door|Window|Barricade|Wall|Build|Break|Destroy/i.test(kind)) return { glyph: '▤', color: '#c293ff' };
  if (/Spawn|Despawn|Enter|Leave|Move|Step|Climb|Fall|Throw|Pickup|Drop/i.test(kind)) return { glyph: '➤', color: '#72d8f1' };
  return { glyph: '•', color: '#d4e3d0' };
}
function formatBytes(bytes) { return bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${(bytes / 1e6).toFixed(0)} MB`; }
function setZoom(multiplier) { zoom.value = Math.max(1, Math.min(8, zoom.value * multiplier)); draw(); }
function resetView() { zoom.value = 1; pan.value = { x: 0, y: 0 }; draw(); }
function zoomMap(event) { setZoom(event.deltaY < 0 ? 1.15 : 0.87); }
function startPan(event) {
  if (event.target.closest('.replay-map-tools,.replay-tile-inspector,.replay-target-hint,.replay-legend,.replay-map-caption')) return;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, panX: pan.value.x, panY: pan.value.y, moved: false };
  viewport.value?.setPointerCapture(event.pointerId);
}
function movePan(event) {
  if (!drag || drag.id !== event.pointerId) return;
  const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
  if (Math.hypot(dx, dy) > 5) drag.moved = true;
  if (panMode.value && drag.moved) { pan.value = { x: drag.panX + dx, y: drag.panY + dy }; draw(); }
}
function endPan(event) {
  if (drag?.id !== event.pointerId) return;
  const current = drag;
  drag = null;
  if (!current.moved && targeting.value) inspectTile(event.clientX, event.clientY);
}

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

watch(floor, (nextFloor) => {
  if (followPlayer.value) {
    const player = entities.value.get(ownCharacter.value);
    if (player && nextFloor !== player.layer + 1) { floor.value = player.layer + 1; return; }
  }
  buildTerrainLayer(); draw();
});
watch(followPlayer, (enabled) => { if (enabled) { centerOnPlayer(); draw(); } });
watch(activeMapId, (nextMapId) => { if (nextMapId) loadMap(nextMapId); });
onMounted(async () => {
  try {
    const captureResponse = await fetch('/api/replay/captures.json');
    if (!captureResponse.ok) throw new Error('No local replay capture service is available.');
    captures.value = await captureResponse.json();
    selectedCapture.value = captures.value[0]?.id || '';
    if (!captures.value.length) error.value = 'No decoded .jsonl captures were found in packet-log/captures.';
    await loadCapture();
  } catch (cause) { error.value = cause.message; }
  resizeObserver = new ResizeObserver(() => { if (followPlayer.value) centerOnPlayer(); draw(); }); if (viewport.value) resizeObserver.observe(viewport.value);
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
.replay-map-source { align-self: center; color: #c6d5c2; font-size: .8rem; }
.replay-toolbar label { display: grid; gap: 3px; min-width: 110px; }
.replay-toolbar select,.replay-speed select { max-width: min(38vw, 300px); min-height: 36px; padding: 5px 8px; border: 1px solid #4b614e; border-radius: 6px; color: #f0f5ed; background: #202d23; font: inherit; }
.replay-error { align-self: center; color: #ffbf9f; }
.replay-viewport { position: relative; min-height: 0; overflow: hidden; touch-action: none; cursor: grab; }
.replay-viewport:active { cursor: grabbing; }
.replay-viewport.targeting,.replay-viewport.targeting:active { cursor: crosshair; }
.replay-viewport canvas { display: block; width: 100%; height: 100%; }
.replay-loading { position: absolute; inset: 50% auto auto 50%; transform: translate(-50%, -50%); color: #c9d8c5; }
.replay-map-caption { position: absolute; top: 8px; left: 10px; padding: 5px 8px; border: 1px solid #435645; border-radius: 5px; color: #d9e6d5; background: #101911df; font-size: .78rem; }
.replay-legend { position: absolute; top: 44px; left: 10px; display: flex; gap: 10px; padding: 6px 8px; border: 1px solid #435645; border-radius: 5px; color: #e2ecdf; background: #101911df; font-size: .75rem; }
.replay-legend span { display: inline-flex; align-items: center; gap: 5px; }
.replay-legend i { width: 9px; height: 9px; border: 1px solid #07100a; border-radius: 50%; }
.player-dot { background: #44ee87; }.friendly-dot { background: #62aaff; }.enemy-dot { background: #ff6268; }
.replay-map-tools { position: absolute; z-index: 3; right: 12px; bottom: 12px; display: flex; flex-direction: column; align-items: center; gap: 7px; }
.replay-map-tool { display: grid; width: 42px; height: 42px; place-items: center; border: 1px solid #789477; border-radius: 50%; color: #f0f5ed; background: #1b281fef; box-shadow: 0 3px 15px #000a; font-size: 21px; cursor: pointer; }
.replay-map-tool .q-icon { font-size: 22px; }
.replay-map-tool.active { border-color: #8dde7c; color: #fff; background: #315a37; box-shadow: 0 0 0 2px #8dde7c66, 0 3px 15px #000a; }
.replay-map-tool:disabled { opacity: .45; cursor: default; }
.replay-target-hint { position: absolute; right: 70px; bottom: 15px; max-width: min(360px, calc(100% - 90px)); padding: 8px 11px; border: 1px solid #789477; border-radius: 8px; color: #eff6eb; background: #142018ed; font-size: .8rem; pointer-events: none; }
.replay-tile-inspector { position: absolute; z-index: 3; left: 12px; bottom: 12px; display: grid; gap: 6px; width: min(420px, calc(100% - 76px)); max-height: min(42%, 340px); overflow: hidden; border: 1px solid #586f59; border-radius: 9px; color: #eaf2e8; background: #101911f2; box-shadow: 0 6px 28px #0009; backdrop-filter: blur(8px); }
.replay-tile-inspector header { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 7px 9px; border-bottom: 1px solid #344b37; color: #c5efa9; }
.replay-tile-inspector header button { width: 30px; height: 30px; border: 1px solid #526753; border-radius: 50%; color: #eef4eb; background: #263529; font-size: 1.1rem; cursor: pointer; }
.replay-tile-inspector p { margin: 0; padding: 8px 10px; color: #c5d3c1; font-size: .8rem; }
.replay-tile-inspector ol { display: grid; gap: 4px; margin: 0; padding: 0 7px 8px; overflow: auto; list-style: none; }
.replay-tile-inspector li { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 2px 7px; padding: 6px 7px; border-radius: 5px; background: #1a271d; font-size: .75rem; }
.replay-tile-inspector li time { grid-row: span 2; color: #a9bba7; font-variant-numeric: tabular-nums; }
.replay-tile-inspector li strong { color: #d2efc0; }
.replay-tile-inspector li span { grid-column: 1 / -1; color: #b5c4b2; overflow-wrap: anywhere; }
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
.replay-control-footer { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.replay-log-toggle { min-height: 34px; padding: 5px 10px; border: 1px solid #5c775d; border-radius: 6px; color: #e7f2e3; background: #26372a; font: inherit; font-size: .8rem; cursor: pointer; }
.replay-log { position: absolute; z-index: 5; top: 78px; right: 12px; bottom: 126px; display: grid; width: min(430px, 42vw); grid-template-rows: auto auto auto minmax(0, 1fr); overflow: hidden; border: 1px solid #566d58; border-radius: 9px; color: #e9f1e7; background: #101911f2; box-shadow: 0 6px 28px #0009; backdrop-filter: blur(8px); }
.replay-log-content { display: flex; min-height: 0; flex-direction: column; overflow: hidden; }
.replay-log-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 9px 10px; border-bottom: 1px solid #3a4c3c; }
.replay-log-header > div { display: grid; gap: 2px; min-width: 0; }
.replay-log-header strong { color: #b8e9a8; }
.replay-log-header span,.replay-log-status { color: #b6c5b3; font-size: .74rem; }
.replay-log-header button { width: 32px; height: 32px; border: 1px solid #526753; border-radius: 5px; color: #eef4eb; background: #263529; font-size: 1.2rem; cursor: pointer; }
.replay-log-navigation { display: flex; justify-content: space-between; gap: 5px; padding: 6px 8px; }
.replay-log-navigation button,.replay-log-more { min-height: 32px; padding: 4px 8px; border: 1px solid #475b49; border-radius: 5px; color: #e6eee3; background: #202d22; font: inherit; font-size: .75rem; cursor: pointer; }
.replay-log-navigation button:disabled { opacity: .4; cursor: default; }
.replay-log-filters { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding: 0 8px 8px; }
.replay-log-filters input,.replay-log-filters select { min-width: 0; min-height: 34px; padding: 5px 7px; border: 1px solid #475b49; border-radius: 5px; color: #edf4ea; background: #1d2a20; font: inherit; font-size: .76rem; }
.replay-event-detail { max-height: 30%; margin: 0 8px 6px; overflow: auto; border: 1px solid #485d4a; border-radius: 5px; color: #dce7d9; background: #1a271d; font-size: .74rem; }
.replay-event-detail summary { padding: 6px 8px; color: #d4efc4; cursor: pointer; }
.replay-event-detail pre { margin: 0; padding: 0 8px 8px; overflow: auto; color: #cbd9c7; white-space: pre-wrap; overflow-wrap: anywhere; }
.replay-event-detail p { margin: 0; padding: 0 8px 8px; color: #acbeaa; }
.replay-log-list { display: grid; flex: 1; align-content: start; gap: 3px; min-height: 0; padding: 0 7px 8px; overflow: auto; overscroll-behavior: contain; }
.replay-log-entry { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 2px 7px; padding: 6px 7px; border: 1px solid transparent; border-radius: 5px; color: #dce7d9; background: #1a271d; text-align: left; font: inherit; font-size: .74rem; cursor: pointer; }
.replay-log-entry:hover,.replay-log-entry:focus-visible { border-color: #8dbb82; background: #263a2a; }
.replay-log-entry time { grid-row: span 2; align-self: start; color: #a9bba7; font-variant-numeric: tabular-nums; }
.replay-log-entry strong { min-width: 0; color: #c7efa9; overflow-wrap: anywhere; }
.replay-log-entry > span { min-width: 0; overflow-wrap: anywhere; }
.replay-log-entry .replay-log-detail { grid-column: 1 / -1; color: #afc0ad; line-height: 1.32; }
.replay-log-more { min-height: 36px; color: #c7efa9; }
.replay-log-status { padding: 10px; }
@media (max-width: 600px) {
  .replay-toolbar { align-items: stretch; gap: 7px; padding: 8px; }
  .replay-title { width: 100%; min-width: 0; }
  .replay-toolbar label { flex: 1 1 30%; min-width: 0; }
  .replay-toolbar select { max-width: 100%; font-size: .78rem; }
  .replay-controls { padding-inline: 8px; }
  .replay-control-footer { align-items: flex-start; }
  .replay-control-footer p { max-width: 58%; }
  .replay-log { top: 128px; right: 6px; bottom: 156px; left: 6px; width: auto; }
  .replay-map-tools { right: 8px; bottom: 8px; gap: 5px; }
  .replay-map-tool { width: 38px; height: 38px; }
  .replay-tile-inspector { left: 7px; bottom: 7px; width: min(360px, calc(100% - 58px)); max-height: 46%; }
  .replay-target-hint { right: 54px; bottom: 9px; font-size: .74rem; }
  .replay-log-filters { grid-template-columns: 1fr; }
}
</style>
