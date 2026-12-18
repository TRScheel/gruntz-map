<template>
  <main class="checkerboard-page" aria-label="Checkerboard terrain">
    <div class="checkerboard-terrain" :style="terrainStyle" aria-hidden="true">
      <span v-for="tile in tileCount" :key="tile" class="checkerboard-tile">
        <FortificationSprite :sprite="grass" :atlas-scale="data.atlasScale" fit="tile" />
      </span>
    </div>
    <div class="checkerboard-grid" :style="terrainStyle" aria-hidden="true"></div>
    <div class="checkerboard-markers" :style="terrainStyle">
      <button v-for="tile in tileCount" :key="tile" class="checkerboard-cell" type="button"
        :aria-label="cellLabel(tile - 1)" :title="cellTitle(tile - 1)" aria-haspopup="dialog"
        :class="{ 'is-route-source': pendingRoute === cellKey(tile - 1), 'is-route-target': routeTargets[cellKey(tile - 1)] != null, 'is-friendly': isFriendly(unitAt(tile - 1)) }"
        @click="clickCell(tile - 1)">
        <span v-if="isTopRow(tile - 1)" class="column-coordinate">{{ columnCoordinate((tile - 1) % columns) }}</span>
        <span v-if="groundAt(tile - 1)" class="terrain-ground" :class="`ground-${groundAt(tile - 1)}`" :title="groundLabel(groundAt(tile - 1))"></span>
        <span v-if="obstacleAt(tile - 1)" class="terrain-obstacle" :class="[`obstacle-${obstacleAt(tile - 1).type}`, ...obstacleAt(tile - 1).sides.map((side) => `side-${side}`)]" :title="obstacleLabel(obstacleAt(tile - 1))"></span>
        <EnemyPortrait v-if="unitAt(tile - 1)" :sprite="sprites[markers[cellKey(tile - 1)]]" />
      </button>
    </div>
    <svg class="route-overlay" :style="terrainStyle" :viewBox="`0 0 ${columns * tileSize} ${rows * tileSize}`" aria-hidden="true">
      <path v-for="route in routeLines" :key="route.key" :d="route.activePath" />
      <template v-for="route in routeLines" :key="route.key">
        <path v-if="route.fadedPath" class="route-unreached" :d="route.fadedPath" />
      </template>
    </svg>
    <div class="combat-outcomes" :style="terrainStyle" aria-hidden="true">
      <span v-for="location in deathLocationMarkers" :key="location.key" class="death-location-tile"
        :style="location.style"></span>
    </div>
    <div class="route-time-callouts" :style="terrainStyle" aria-hidden="true">
      <span v-for="callout in routeTimeCallouts" :key="callout.key" class="route-time-callout" :style="callout.style">
        {{ callout.label }}
      </span>
    </div>
    <div class="death-callouts" :style="terrainStyle" aria-live="polite">
      <span v-for="callout in deathCallouts" :key="callout.key" class="death-location-callout" :style="callout.style">
        Most likely kill · {{ callout.percent }}%
      </span>
    </div>
    <aside class="simulation-panel" aria-live="polite">
      <header class="simulation-panel-header">
        <div><strong>Tick estimates</strong><span>20 game ticks per second</span></div>
        <div class="simulation-panel-actions">
          <button type="button" :aria-pressed="terrainMode" @click="terrainMode = !terrainMode">{{ terrainMode ? 'Terrain placement on' : 'Place terrain' }}</button>
          <button v-if="Object.keys(markers).length || Object.keys(terrainTiles).length" type="button" @click="resetBoard">Reset board</button>
        </div>
      </header>
      <p v-if="pendingRoute != null" class="simulation-prompt">Click the destination tile for {{ unitAt(indexForKey(pendingRoute))?.name }}.</p>
      <div v-if="routeReports.length" class="estimate-list">
        <article v-for="report in routeReports" :key="report.key" class="estimate-card">
          <strong>{{ report.unit.name }} path</strong>
          <span>{{ report.distance }} tiles · {{ formatTicks(report.ticks) }} to destination</span>
          <span v-if="report.terrainDelayTicks">Terrain adds {{ formatTicks(report.terrainDelayTicks) }} to the clear route.</span>
          <label v-if="report.isPavn" class="pavn-mode-select"><span>PAVN movement</span><select v-model="pavnModes[report.key]"><option value="crawling">Crawling</option><option value="standing">Standing</option><option value="banzai">Banzai</option></select></label>
          <span v-if="report.blockedBy">Direct path blocked by {{ report.blockedBy.name }}; detour pathing is not modeled.</span>
        </article>
      </div>
      <div v-if="combatReports.length" class="estimate-list">
        <article v-for="report in combatReports" :key="report.key" class="estimate-card combat-estimate">
          <strong>{{ report.friendly.name }} → {{ report.enemy.name }}</strong>
          <span v-if="report.result.rounds">Shots fired to kill, including misses: {{ report.result.rounds.min }}–{{ report.result.rounds.max }} · median {{ report.result.rounds.median }}</span>
          <span v-if="report.result.magazineKills">Per {{ report.result.magazineKills.rounds }}-round magazine: {{ report.result.magazineKills.min }}–{{ report.result.magazineKills.max }} kills · about {{ report.result.magazineKills.median }} at the median shot count</span>
          <span v-if="report.result.coverReduction?.max">Terrain cover cuts hit odds by {{ report.result.coverReduction.min }}–{{ report.result.coverReduction.max }}% along this firing run.</span>
          <span v-if="report.result.ticks">Kill time (when killed): {{ formatTicks(report.result.ticks.min) }}–{{ formatTicks(report.result.ticks.max) }} · median {{ formatTicks(report.result.ticks.median) }}</span>
          <span v-if="report.result.range90">Central 90% kill time: {{ formatTicks(report.result.range90[0]) }}–{{ formatTicks(report.result.range90[1]) }}</span>
          <span v-if="report.result.mostLikelyDeath">Most likely kill tile: column {{ columnCoordinate(report.result.mostLikelyDeath.col) }}, row {{ report.result.mostLikelyDeath.row + 1 }} ({{ report.result.mostLikelyDeath.percent }}% of kills)</span>
          <span v-if="report.result.deathRange">Observed kill tiles span columns {{ columnCoordinate(report.result.deathRange.minCol) }}–{{ columnCoordinate(report.result.deathRange.maxCol) }}, rows {{ report.result.deathRange.minRow + 1 }}–{{ report.result.deathRange.maxRow + 1 }} ({{ report.result.deathRange.observedSquares }} distinct squares, highlighted on the map)</span>
          <span>Target killed in {{ report.result.killedFirstPercent }}% of trials · unresolved {{ report.result.unresolvedPercent }}%</span>
          <span v-if="report.result.noLineOfFire">No line of fire: the weapon faces right and the target is behind it, off the row, or out of range.</span>
          <span v-if="report.result.reachedGoalFirstPercent != null">Outcome: {{ report.result.killedFirstPercent }}% killed en route · {{ report.result.reachedGoalFirstPercent }}% reached destination first · {{ report.result.unresolvedPercent }}% unresolved</span>
          <span>{{ report.result.samples }} firing sequences · {{ report.result.weapon }} vs a {{ report.result.targetDamageThreshold }}-damage kill threshold</span>
          <span v-if="report.enemy.id === 'facehugger'">The facehugger has 5 HP. A close-range M41A Mk2 hit deals about 44 damage, so one landed shot kills it. This estimate models a held Auto trigger; shots fired includes misses, and rifle damage falls with distance.</span>
          <span v-if="report.enemy.id === 'east-rifleman'">PAVN Rifleman: 200 damage to die; 15% bullet armor on covered body zones.</span>
          <span v-if="report.result.routeBlockedByEmplacement">The straight route crosses a dense emplacement tile; the target stops on the near side instead of pathing around it.</span>
        </article>
      </div>
      <p class="simulation-limit">Second labels mark the unit's route position; the faded section is beyond the latest simulated kill. Route timing includes wire slowdowns and 2-second trench or barricade climbs. Shots account for trench and sandbag/concrete barricade cover, weapon range, scatter, and damage falloff; they follow the selected route and skip reloading and hit-zone detail.</p>
      <p v-if="!routeReports.length && !combatReports.length && pendingRoute == null" class="simulation-empty">Place an enemy, then click a destination. Add an armed Marine on the same row for a combat estimate.</p>
    </aside>

    <dialog ref="pickerDialog" class="enemy-picker-dialog" aria-labelledby="enemy-picker-title" @close="pickerOpen = false">
      <section class="enemy-picker">
        <header class="enemy-picker-header">
          <div>
            <h1 id="enemy-picker-title">Place a unit</h1>
            <p>{{ selectedSquareLabel }}</p>
          </div>
          <button class="enemy-picker-close" type="button" aria-label="Close enemy picker" @click="pickerOpen = false">×</button>
        </header>
        <label class="enemy-picker-search">
          <span>Find a unit</span>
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

    <dialog ref="terrainDialog" class="terrain-editor-dialog" aria-labelledby="terrain-editor-title" @close="terrainDialogOpen = false">
      <section class="terrain-editor">
        <header class="enemy-picker-header">
          <div><h1 id="terrain-editor-title">Tile terrain</h1><p>{{ selectedSquareLabel }}</p></div>
          <button class="enemy-picker-close" type="button" aria-label="Close terrain editor" @click="terrainDialogOpen = false">×</button>
        </header>
        <label class="terrain-select"><span>Ground terrain</span>
          <select v-model="draftGround">
            <option value="">None</option><option value="dug-trench">Dug trench</option><option value="sandbagged-trench">Sandbagged trench</option><option value="concrete-trench">Concrete trench</option>
          </select>
        </label>
        <label class="terrain-select"><span>Tile obstacle</span>
          <select v-model="draftObstacle">
            <option value="">None</option><option value="barbed-wire">Barbed wire</option><option value="razor-wire">Razor wire</option><option value="sandbag-barricade">Sandbag barricade</option><option value="metal-barricade">Metal barricade</option><option value="wooden-barricade">Wooden barricade</option><option value="concrete-barricade">Concrete barricade</option>
          </select>
        </label>
        <fieldset v-if="isSidedObstacle(draftObstacle)" class="terrain-sides">
          <legend>Barricade side</legend>
          <label><input v-model="draftSideChoice" type="radio" value="west" /> West</label>
          <label><input v-model="draftSideChoice" type="radio" value="east" /> East</label>
          <label><input v-model="draftSideChoice" type="radio" value="both" /> Both</label>
        </fieldset>
        <p class="terrain-editor-note">Wire and trenches cover the tile. Barricades sit on its west or east edge.</p>
        <footer class="enemy-picker-footer">
          <button type="button" class="enemy-picker-remove" @click="clearTerrain">Clear terrain</button>
          <button type="button" class="enemy-picker-done" @click="saveTerrain">Apply</button>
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
import { estimateCombatTicks, estimatePathTicks, positionAtTick, GAME_TICKS_PER_SECOND } from './checkerboard-simulation.js';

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
const terrainTiles = ref({});
const terrainMode = ref(false);
const routeTargets = ref({});
const pavnModes = ref({});
const pendingRoute = ref(null);
const selectedIndex = ref(0);
const pickerOpen = ref(false);
const pickerDialog = ref(null);
const terrainDialogOpen = ref(false);
const terrainDialog = ref(null);
const draftGround = ref('');
const draftObstacle = ref('');
const draftSideChoice = ref('east');
const enemyFilter = ref('');
const columns = computed(() => {
  const visibleColumns = Math.ceil(viewport.value.width / tileSize);
  return visibleColumns % 2 === 0 ? visibleColumns + 1 : visibleColumns;
});
const rows = computed(() => Math.ceil(viewport.value.height / tileSize));
const tileCount = computed(() => columns.value * rows.value);
const friendlyIds = new Set(['checkerboard-m2', 'checkerboard-m60', 'checkerboard-heavy-pulse', 'checkerboard-pulse-mk2']);
const selectedSquareLabel = computed(() => `Column ${columnCoordinate(selectedIndex.value % columns.value)}, row ${Math.floor(selectedIndex.value / columns.value) + 1}`);
const filteredGroups = computed(() => {
  const query = enemyFilter.value.trim().toLocaleLowerCase();
  return enemyGroups.map((group) => ({
    ...group,
    units: group.units.filter((unit) => !query || `${unit.name} ${unit.id} ${unit.variants || ''} ${group.label}`.toLocaleLowerCase().includes(query)),
  })).filter(({ units }) => units.length);
});
const terrainStyle = computed(() => ({
  '--columns': columns.value,
  '--rows': rows.value,
  left: `${Math.round((viewport.value.width - columns.value * tileSize) / 2)}px`,
  gridTemplateColumns: `repeat(${columns.value}, ${tileSize}px)`,
}));
function columnCoordinate(index) { return index - Math.floor(columns.value / 2); }
function isTopRow(index) { return Math.floor(index / columns.value) === 0; }
function cellKey(index) { return `${index % columns.value}:${Math.floor(index / columns.value)}`; }
function unitAt(index) { return enemyGroups.flatMap(({ units }) => units).find(({ id }) => id === markers.value[cellKey(index)]); }
function groundAt(index) { return terrainTiles.value[cellKey(index)]?.ground || ''; }
function obstacleAt(index) { return terrainTiles.value[cellKey(index)]?.obstacle || null; }
function groundLabel(id) { return ({ 'dug-trench': 'Dug trench', 'sandbagged-trench': 'Sandbagged trench', 'concrete-trench': 'Concrete trench' })[id] || ''; }
function obstacleLabel(obstacle) { return obstacle ? `${({ 'barbed-wire': 'Barbed wire', 'razor-wire': 'Razor wire', 'sandbag-barricade': 'Sandbag barricade', 'metal-barricade': 'Metal barricade', 'wooden-barricade': 'Wooden barricade', 'concrete-barricade': 'Concrete barricade' })[obstacle.type]}${obstacle.sides?.length ? ` · ${obstacle.sides.join(' + ')}` : ''}` : ''; }
function isSidedObstacle(id) { return ['sandbag-barricade', 'metal-barricade', 'wooden-barricade', 'concrete-barricade'].includes(id); }
function indexForKey(key) {
  const [col, row] = key.split(':').map(Number);
  return row * columns.value + col;
}
function isFriendly(unit) { return friendlyIds.has(unit?.id); }
function cellLabel(index) {
  const unit = unitAt(index);
  return `${selectedIndex.value === index ? 'Selected ' : ''}column ${columnCoordinate(index % columns.value)}, row ${Math.floor(index / columns.value) + 1}${unit ? `: ${unit.name}` : ': empty'}; choose a unit or destination`;
}
function cellTitle(index) {
  const unit = unitAt(index);
  return `${unit ? `${unit.name} · ` : ''}Column ${columnCoordinate(index % columns.value)}, row ${Math.floor(index / columns.value) + 1}`;
}
function openPicker(index) {
  selectedIndex.value = index;
  enemyFilter.value = '';
  pickerOpen.value = true;
}
function clickCell(index) {
  const key = cellKey(index);
  if (terrainMode.value) {
    selectedIndex.value = index;
    const existing = terrainTiles.value[key] || {};
    draftGround.value = existing.ground || '';
    draftObstacle.value = existing.obstacle?.type || '';
    draftSideChoice.value = existing.obstacle?.sides?.length === 2 ? 'both' : existing.obstacle?.sides?.[0] || 'east';
    terrainDialogOpen.value = true;
    return;
  }
  if (pendingRoute.value != null) {
    if (key !== pendingRoute.value) routeTargets.value[pendingRoute.value] = key;
    pendingRoute.value = null;
    return;
  }
  const unit = unitAt(index);
  if (unit && !isFriendly(unit)) {
    pendingRoute.value = key;
    selectedIndex.value = index;
    return;
  }
  openPicker(index);
}
function saveTerrain() {
  const key = cellKey(selectedIndex.value);
  const obstacle = draftObstacle.value ? {
    type: draftObstacle.value,
    sides: isSidedObstacle(draftObstacle.value) ? (draftSideChoice.value === 'both' ? ['west', 'east'] : [draftSideChoice.value]) : [],
  } : null;
  if (!draftGround.value && !obstacle) delete terrainTiles.value[key];
  else terrainTiles.value[key] = { ground: draftGround.value, obstacle };
  terrainDialogOpen.value = false;
}
function clearTerrain() {
  delete terrainTiles.value[cellKey(selectedIndex.value)];
  terrainDialogOpen.value = false;
}
function placeEnemy(unit) {
  const key = cellKey(selectedIndex.value);
  markers.value[key] = unit.id;
  if (unit.id.startsWith('east-') && !pavnModes.value[key]) pavnModes.value[key] = 'standing';
  delete routeTargets.value[key];
  pickerOpen.value = false;
  if (!isFriendly(unit)) pendingRoute.value = key;
}
function clearSquare() {
  const key = cellKey(selectedIndex.value);
  delete markers.value[key];
  delete routeTargets.value[key];
  delete pavnModes.value[key];
  if (pendingRoute.value === key) pendingRoute.value = null;
  pickerOpen.value = false;
}
function resetBoard() {
  markers.value = {};
  terrainTiles.value = {};
  routeTargets.value = {};
  pavnModes.value = {};
  pendingRoute.value = null;
}
function formatTicks(ticks) {
  const seconds = ticks / GAME_TICKS_PER_SECOND;
  return `${ticks} ticks (${seconds.toFixed(seconds < 10 ? 1 : 0)} s)`;
}
const routeReports = computed(() => Object.entries(routeTargets.value).flatMap(([source, target]) => {
  const unit = unitAt(indexForKey(source));
  if (!unit || isFriendly(unit)) return [];
  const sourceIndex = indexForKey(source), targetIndex = indexForKey(target);
  const sourceCol = sourceIndex % columns.value, sourceRow = Math.floor(sourceIndex / columns.value);
  const targetCol = targetIndex % columns.value, targetRow = Math.floor(targetIndex / columns.value);
  const blockedEntry = sourceRow === targetRow ? Object.entries(markers.value).find(([key, id]) => {
    if (!['checkerboard-m2', 'checkerboard-m60'].includes(id)) return false;
    const obstacle = indexForKey(key), obstacleCol = obstacle % columns.value;
    return Math.floor(obstacle / columns.value) === sourceRow
      && (obstacleCol - sourceCol) * (targetCol - obstacleCol) >= 0
      && obstacleCol !== sourceCol;
  }) : null;
  const blockedBy = blockedEntry ? unitAt(indexForKey(blockedEntry[0])) : null;
  const isPavn = unit.id.startsWith('east-');
  const mode = isPavn ? (pavnModes.value[source] || 'standing') : 'default';
  return [{ key: source, unit, blockedBy, isPavn, mode, ...estimatePathTicks(unit, sourceIndex, targetIndex, columns.value, terrainTiles.value, mode) }];
}));
const combatReports = computed(() => {
  const enemies = Object.entries(markers.value).filter(([, id]) => !friendlyIds.has(id));
  const friendlies = Object.entries(markers.value).filter(([, id]) => friendlyIds.has(id));
  return enemies.flatMap(([enemyKey]) => friendlies.flatMap(([friendlyKey]) => {
    const enemyIndex = indexForKey(enemyKey), friendlyIndex = indexForKey(friendlyKey);
    if (Math.floor(enemyIndex / columns.value) !== Math.floor(friendlyIndex / columns.value)) return [];
    const enemy = unitAt(enemyIndex), friendly = unitAt(friendlyIndex);
    const destination = routeTargets.value[enemyKey];
    const goalIndex = destination == null ? null : indexForKey(destination);
    const result = estimateCombatTicks(friendly, enemy, {
      shooterCol: friendlyIndex % columns.value,
      shooterRow: Math.floor(friendlyIndex / columns.value),
      sourceCol: enemyIndex % columns.value,
      sourceRow: Math.floor(enemyIndex / columns.value),
      goalCol: goalIndex == null ? null : goalIndex % columns.value,
      goalRow: goalIndex == null ? null : Math.floor(goalIndex / columns.value),
      columns: columns.value,
      terrain: terrainTiles.value,
      movementMode: enemy.id.startsWith('east-') ? (pavnModes.value[enemyKey] || 'standing') : 'default',
    }, 7331 + enemyIndex * 37 + friendlyIndex);
    return result ? [{ key: `${enemyKey}:${friendlyKey}`, enemyKey, enemy, friendly, result }] : [];
  }));
});
function routePoint(col, row) { return `${(col + 0.5) * tileSize} ${(row + 0.5) * tileSize}`; }
function activeRoutePath(source, cutoff, goalCol, sourceRow) {
  if (cutoff.row === sourceRow) return `M ${routePoint(source.col, source.row)} L ${routePoint(cutoff.col, cutoff.row)}`;
  return `M ${routePoint(source.col, source.row)} L ${routePoint(goalCol, sourceRow)} L ${routePoint(cutoff.col, cutoff.row)}`;
}
function remainingRoutePath(cutoff, goal, goalCol, sourceRow) {
  if (cutoff.row === sourceRow) return `M ${routePoint(cutoff.col, cutoff.row)} L ${routePoint(goalCol, sourceRow)} L ${routePoint(goal.col, goal.row)}`;
  return `M ${routePoint(cutoff.col, cutoff.row)} L ${routePoint(goal.col, goal.row)}`;
}
const routeLines = computed(() => routeReports.value.map(({ key, unit, distance }) => {
  const source = indexForKey(key), target = indexForKey(routeTargets.value[key]);
  const sourceCol = source % columns.value, sourceRow = Math.floor(source / columns.value);
  const goalCol = target % columns.value, goalRow = Math.floor(target / columns.value);
  const sureKill = combatReports.value
    .filter(({ enemyKey, result }) => enemyKey === key && result.killedFirstPercent === 100
      && !result.noLineOfFire && result.ticks)
    .sort((first, second) => first.result.ticks.max - second.result.ticks.max)[0];
  const sureKillTick = sureKill?.result.ticks.max ?? null;
  const cutoff = sureKillTick == null
    ? { col: goalCol, row: goalRow }
    : positionAtTick(unit, source, target, columns.value, sureKillTick, terrainTiles.value, unit.id.startsWith('east-') ? (pavnModes.value[key] || 'standing') : 'default');
  const sourcePoint = { col: sourceCol, row: sourceRow };
  const goalPoint = { col: goalCol, row: goalRow };
  const fadedPath = sureKillTick != null && (cutoff.col !== goalCol || cutoff.row !== goalRow)
    ? remainingRoutePath(cutoff, goalPoint, goalCol, sourceRow)
    : '';
  return {
    key,
    activePath: activeRoutePath(sourcePoint, cutoff, goalCol, sourceRow),
    fadedPath,
    sureKillTick,
    source,
    target,
    unit,
    distance,
  };
}));
const routeTimeCallouts = computed(() => routeLines.value.flatMap((route) => {
  const mode = route.unit.id.startsWith('east-') ? (pavnModes.value[route.key] || 'standing') : 'default';
  const lastTick = route.sureKillTick ?? estimatePathTicks(route.unit, route.source, route.target, columns.value, terrainTiles.value, mode).ticks;
  const callouts = [];
  for (let second = 1; second * GAME_TICKS_PER_SECOND <= lastTick; second += 1) {
    const position = positionAtTick(route.unit, route.source, route.target, columns.value, second * GAME_TICKS_PER_SECOND, terrainTiles.value, mode);
    callouts.push({
      key: `${route.key}:${second}`,
      label: `${second}s`,
      style: {
        left: `${(position.col + 0.5) * tileSize}px`,
        top: `${position.row * tileSize + 5}px`,
      },
    });
  }
  return callouts;
}));
const deathLocationMarkers = computed(() => combatReports.value.flatMap(({ key, result }) => (
  result.deathLocations || []
).map(({ col, row, percent }) => ({
  key: `${key}:${col}:${row}`,
  style: {
    gridColumn: String(col + 1),
    gridRow: String(row + 1),
    '--kill-fill': `${Math.min(44, 12 + percent * 0.32)}%`,
    '--kill-border': `${Math.min(95, 45 + percent * 0.5)}%`,
    '--kill-glow': `${Math.min(35, percent * 0.35)}%`,
  },
}))));
const deathCallouts = computed(() => combatReports.value.flatMap(({ key, result }) => {
  const location = result.mostLikelyDeath;
  if (!location) return [];
  return [{
    key,
    percent: location.percent,
    style: {
      left: `${(location.col + 0.5) * tileSize}px`,
      top: `${location.row * tileSize}px`,
    },
  }];
}));
function updateViewport() {
  viewport.value = { width: window.innerWidth, height: window.innerHeight };
}

watch(pickerOpen, (open) => {
  const dialog = pickerDialog.value;
  if (!dialog) return;
  if (open && !dialog.open) dialog.showModal();
  else if (!open && dialog.open) dialog.close();
});
watch(terrainDialogOpen, (open) => {
  const dialog = terrainDialog.value;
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
  z-index: 4;
  inset: 0 auto auto 0;
  display: grid;
  grid-auto-rows: 64px;
  width: max-content;
  height: max-content;
}
.checkerboard-cell {
  position: relative;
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
.column-coordinate { position: absolute; z-index: 3; top: 0; left: 1px; display: grid; width: 64px; height: 22px; place-items: center; border-right: 1px solid #c8e9b870; border-bottom: 1px solid #c8e9b870; color: #eef7e8; background: #101911bd; font: 700 11px/1 ui-monospace, SFMono-Regular, Menlo, monospace; text-shadow: 0 1px 2px #000; pointer-events: none; }
.checkerboard-cell :deep(.enemy-portrait) { position: relative; z-index: 1; }
.terrain-ground,.terrain-obstacle { position: absolute; inset: 0; pointer-events: none; }
.terrain-ground { z-index: 0; margin: 5px; border: 2px solid #d9bd79; background: #997d4c80; box-shadow: inset 0 0 0 2px #5e4b2b80; }
.ground-sandbagged-trench { border-color: #d9bd79; background: #a98a5290; box-shadow: inset 0 0 0 7px #d2b86a80; }
.ground-concrete-trench { border-color: #afb9ad; background: #56615b90; box-shadow: inset 0 0 0 7px #9ca9a080; }
.terrain-obstacle { z-index: 1; }
.obstacle-barbed-wire,.obstacle-razor-wire { inset: 21px 3px; border-top: 3px dashed #e0c98b; border-bottom: 3px dashed #e0c98b; background: repeating-linear-gradient(120deg, transparent 0 8px, #d9d0a0 9px 11px, transparent 12px 18px); opacity: .95; }
.obstacle-razor-wire { border-color: #d4dadd; background: repeating-linear-gradient(120deg, transparent 0 5px, #d6e4e3 6px 8px, transparent 9px 14px); }
.obstacle-sandbag-barricade,.obstacle-metal-barricade,.obstacle-wooden-barricade,.obstacle-concrete-barricade { inset: 2px auto 2px 0; width: 8px; border: 1px solid var(--edge-highlight); border-radius: 3px; background: repeating-linear-gradient(to bottom, var(--edge-color) 0 8px, #172018 9px 11px); box-shadow: 0 0 5px #111; }
.obstacle-sandbag-barricade { --edge-color: #c5ad72; --edge-highlight: #e6d6aa; }
.obstacle-metal-barricade { --edge-color: #9ba5a3; --edge-highlight: #c3c9c5; }
.obstacle-wooden-barricade { --edge-color: #a97844; --edge-highlight: #d3a66b; }
.obstacle-concrete-barricade { --edge-color: #8b918c; --edge-highlight: #c2c5be; }
.terrain-obstacle.side-west { left: 0; right: auto; }
.terrain-obstacle.side-east { left: auto; right: 0; }
.terrain-obstacle.side-west.side-east { left: 0; right: 0; width: auto; border: 0; background: transparent; box-shadow: inset 7px 0 var(--edge-color), inset -7px 0 var(--edge-color), 0 0 4px #111; }
.checkerboard-cell:hover { background: #a8ef6b25; }
.checkerboard-cell.is-route-source { background: #74e6a045; box-shadow: inset 0 0 0 3px #7be8a8; }
.checkerboard-cell.is-route-target { background: #ffd96a45; box-shadow: inset 0 0 0 3px #ffd96a; }
.checkerboard-cell.is-friendly :deep(.enemy-portrait) { filter: drop-shadow(0 0 5px #71e9a8); }
.checkerboard-cell:focus-visible { outline: 2px solid #a8ef6b; outline-offset: -3px; }
.checkerboard-cell :deep(.enemy-portrait) { width: 62px; height: 62px; overflow: visible; }
.checkerboard-cell :deep(.enemy-portrait img),
.checkerboard-cell :deep(.enemy-portrait canvas) { width: 56px; height: 56px; }
.route-overlay { position: absolute; z-index: 2; inset: 0 auto auto 0; width: max(100vw, calc(var(--columns) * 64px)); height: max(100vh, calc(var(--rows) * 64px)); pointer-events: none; }
.route-overlay path { fill: none; stroke: #ffe078; stroke-width: 4; stroke-dasharray: 10 7; stroke-linecap: round; stroke-linejoin: round; filter: drop-shadow(0 1px 3px #172018); }
.route-overlay .route-unreached { opacity: .24; filter: none; }
.combat-outcomes,.death-callouts { position: absolute; inset: 0 auto auto 0; width: max-content; height: max-content; pointer-events: none; }
.combat-outcomes { z-index: 3; display: grid; grid-template-columns: repeat(var(--columns), 64px); grid-auto-rows: 64px; }
.death-location-tile { display: block; width: 64px; height: 64px; border: 3px solid rgb(255 91 76 / var(--kill-border)); background: rgb(239 57 52 / var(--kill-fill)); box-shadow: inset 0 0 14px rgb(255 75 60 / var(--kill-glow)); }
.death-callouts { z-index: 5; }
.death-location-callout { position: absolute; display: block; transform: translate(-50%, calc(-100% - 5px)); padding: 5px 8px; border: 1px solid #ff9382; border-radius: 6px; color: #fff4ef; background: #541e1bea; box-shadow: 0 2px 8px #000a; font-size: .72rem; font-weight: 750; white-space: nowrap; }
.death-location-callout::after { position: absolute; top: 100%; left: calc(50% - 5px); width: 8px; height: 8px; border-right: 1px solid #ff9382; border-bottom: 1px solid #ff9382; background: #541e1b; content: ''; transform: translateY(-4px) rotate(45deg); }
.route-time-callouts { position: absolute; z-index: 3; inset: 0 auto auto 0; width: max-content; height: max-content; pointer-events: none; }
.route-time-callout { position: absolute; transform: translateX(-50%); padding: 2px 5px; border: 1px solid #ffe078; border-radius: 999px; color: #fff5c8; background: #202317e8; box-shadow: 0 1px 4px #000b; font-size: .65rem; font-weight: 800; line-height: 1.2; white-space: nowrap; }
.simulation-panel {
  position: absolute;
  z-index: 6;
  right: max(12px, env(safe-area-inset-right));
  bottom: max(12px, env(safe-area-inset-bottom));
  left: max(12px, env(safe-area-inset-left));
  max-height: min(30dvh, 290px);
  overflow: auto;
  padding: 12px 14px;
  border: 1px solid #74866e;
  border-radius: 10px;
  color: #edf4e8;
  background: #101911ed;
  box-shadow: 0 4px 20px #0008;
  backdrop-filter: blur(7px);
}
.simulation-panel-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.simulation-panel-actions { display: flex; flex-wrap: wrap; gap: 6px; }
.simulation-panel-header > div { display: grid; gap: 2px; }
.simulation-panel-header strong { color: #b9efa9; font-size: 1rem; }
.simulation-panel-header span,.simulation-limit { color: #c1d0bd; font-size: .75rem; }
.simulation-panel-header button { min-height: 34px; padding: 4px 9px; border: 1px solid #788b72; border-radius: 6px; color: #f0f5e8; background: #263329; font: inherit; cursor: pointer; }
.simulation-panel-header button[aria-pressed="true"] { border-color: #a8ef6b; color: #142015; background: #a8ef6b; }
.simulation-prompt { margin: 8px 0 0; color: #ffe28b; font-weight: 700; }
.estimate-list { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
.estimate-card { display: grid; gap: 3px; min-width: min(240px, 100%); padding: 8px 10px; border-left: 3px solid #85d89c; border-radius: 4px; background: #26342a; font-size: .8rem; }
.estimate-card strong { color: #d0f2c1; }
.pavn-mode-select { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; margin-top: 3px; color: #d8e8d3; }
.pavn-mode-select select { min-height: 32px; padding: 4px 8px; border: 1px solid #667b61; border-radius: 5px; color: #f2f6ee; background: #1d2a20; font: inherit; }
.combat-estimate { border-color: #ffcf68; }
.simulation-limit { margin: 8px 0 0; line-height: 1.35; }
.simulation-empty { margin: 8px 0 0; color: #d2dcd0; font-size: .82rem; }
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
.terrain-editor-dialog { width: min(520px, calc(100vw - 24px)); max-height: min(90dvh, 720px); padding: 0; border: 1px solid #667663; border-radius: 10px; color: #edf4e8; background: #111a13; box-shadow: 0 18px 60px #000c; }
.terrain-editor { display: grid; gap: 16px; padding: 18px; }
.terrain-select { display: grid; gap: 6px; color: #dce9d7; }
.terrain-select select { min-height: 42px; width: 100%; padding: 8px 10px; border: 1px solid #526451; border-radius: 6px; color: #f1f5ed; background: #202c22; font: inherit; }
.terrain-sides { display: flex; flex-wrap: wrap; gap: 14px; padding: 12px; border: 1px solid #526451; border-radius: 6px; }
.terrain-sides legend { padding: 0 5px; color: #c9e8bd; }
.terrain-sides label { display: inline-flex; align-items: center; gap: 6px; }
.terrain-sides input { accent-color: #a8ef6b; }
.terrain-sides span,.terrain-editor-note { color: #b9c9b5; font-size: .82rem; }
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
  .simulation-panel { max-height: min(35dvh, 260px); padding: 9px 10px; }
  .estimate-list { display: grid; }
  .estimate-card { min-width: 0; }
  .enemy-picker-options { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .enemy-picker-option { min-height: 102px; }
}
</style>
