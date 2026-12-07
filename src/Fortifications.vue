<template>
  <main class="fortifications">
    <header>
      <h1>Fortifications</h1>
      <p>See how trenches and concrete palisades affect incoming fire in Gruntz.</p>
    </header>

    <div class="fortification-layout">
      <section class="fortification-controls" aria-label="Compare fortification protection">
        <label for="fortification-type">Fortification</label>
        <select id="fortification-type" v-model="selectedId" @change="situationId = situations[0].id">
          <option v-for="entry in fortifications" :key="entry.id" :value="entry.id">{{ entry.label }}</option>
          <optgroup label="Wall and trench">
            <option v-for="entry in combinations" :key="entry.id" :value="entry.id">{{ entry.label }}</option>
          </optgroup>
        </select>
        <fieldset>
          <legend>Attack</legend>
          <div class="fortification-options">
            <button v-for="[id, label] in attacks" :key="id" type="button" :aria-pressed="attack === id" @click="attack = id">{{ label }}</button>
          </div>
        </fieldset>
        <fieldset>
          <legend>Situation</legend>
          <div class="fortification-options situation-options">
            <button v-for="entry in situations" :key="entry.id" type="button" :aria-pressed="situationId === entry.id"
              @click="situationId = entry.id">{{ entry.label }}</button>
          </div>
        </fieldset>
        <fieldset v-if="attack === 'blast'">
          <legend>Blast target</legend>
          <div class="fortification-options">
            <button type="button" :aria-pressed="!objectTarget" @click="objectTarget = false">Person</button>
            <button type="button" :aria-pressed="objectTarget" @click="objectTarget = true">Supply crate</button>
          </div>
        </fieldset>
        <fieldset v-if="!showObject">
          <legend>Target posture</legend>
          <div class="fortification-options">
            <button type="button" :aria-pressed="!prone" @click="prone = false">Standing</button>
            <button type="button" :aria-pressed="prone" @click="prone = true">Prone</button>
          </div>
        </fieldset>
        <template v-if="showTravel">
          <label for="trench-travel">Bullet travel past the lip <output for="trench-travel">{{ travel }} tiles</output></label>
          <input id="trench-travel" v-model.number="travel" type="range" min="0" max="4" step="0.5" />
        </template>
      </section>

      <section class="fortification-scenario" aria-labelledby="fortification-scenario-title">
        <h2 id="fortification-scenario-title">{{ situation.label }}</h2>
        <figure class="fortification-diagram">
          <div class="diagram-board" :class="{ 'trench-board': fortification.trench }" aria-hidden="true">
            <div class="diagram-terrain">
              <span v-for="tile in tiles" :key="tile.id" class="diagram-tile" :class="{ 'diagram-trench-tile': tile.trench }">
                <FortificationSprite :sprite="tile.trench ? fortification.sprite : tile.grass" :atlas-scale="atlasScale" fit="tile" />
                <FortificationSprite v-for="(piece, index) in tile.rim" :key="index" :sprite="piece" :atlas-scale="atlasScale" fit="overlay" />
              </span>
            </div>
            <div v-if="wall" class="diagram-wall">
              <div v-for="(halves, index) in wallRows" :key="index" class="diagram-wall-tile">
                <FortificationSprite v-for="(half, side) in halves" :key="side" :sprite="half" :atlas-scale="atlasScale" fit="overlay" />
              </div>
            </div>
            <div class="diagram-path" :class="{ 'bullet-path': attack === 'bullet' }" :style="{ left: sourcePosition + '%', width: targetPosition - sourcePosition + '%' }"></div>
            <div class="diagram-marker diagram-source" :style="{ left: sourcePosition + '%' }">
              <FortificationSprite :sprite="attack === 'bullet' ? sprites.rifle : sprites.grenade" :atlas-scale="atlasScale" :size="50" />
              <span>{{ attack === 'bullet' ? 'Shooter' : 'Detonation' }}</span>
            </div>
            <div class="diagram-marker diagram-target" :style="{ left: targetPosition + '%' }">
              <div class="target-image" :class="{ 'target-prone': prone && !showObject }">
                <FortificationSprite :sprite="showObject ? sprites.crate : sprites.target" :atlas-scale="atlasScale" :size="54" />
              </div>
              <span>{{ showObject ? 'Supply crate' : prone ? 'Prone target' : 'Standing target' }}</span>
            </div>
          </div>
          <figcaption>{{ showObject ? situation.caption.replace('target', 'crate') : situation.caption }}</figcaption>
        </figure>
        <div class="fortification-result" aria-live="polite">
          <span>{{ result.label }}</span>
          <strong>{{ result.summary ?? `${result.value}%` }}</strong>
          <meter v-if="result.value !== undefined" min="0" max="100" :value="result.value" :aria-label="result.label" />
          <p>{{ result.explanation }}</p>
        </div>
      </section>
    </div>

    <section class="fortification-table" aria-labelledby="fortification-reference-title">
      <h2 id="fortification-reference-title">Protection by fortification</h2>
      <p>Each pair shows standing then prone. Trench bullet cover is shown at full strength. For a palisade, the attack must cross the wall within {{ palisade.reach }} tiles of the target.</p>
      <div class="fortification-table-scroll" tabindex="0" role="region" aria-label="Fortification comparison table">
        <table>
          <thead>
            <tr><th scope="col">Fortification</th><th scope="col">Bullet cover</th><th scope="col">Blast taken</th><th scope="col">Fragment hit gets through</th></tr>
          </thead>
          <tbody>
            <tr v-for="entry in fortifications" :key="entry.id">
              <th scope="row">{{ entry.label }}</th>
              <td>{{ formatPair(entry.bullet) }}</td>
              <td>{{ formatPair(entry.blast) }}</td>
              <td>{{ formatPair(entry.fragment) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>Trench blast containment applies to people. Breakable objects use their own blast resistance and may benefit from separate wall cover.</p>
      <p class="fortification-source">Values from Gruntz {{ gameVersion }}. <a href="https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-a679310ba.1700/">Gruntz notes on blast cover and knockback</a></p>
    </section>
  </main>
</template>

<script setup>
import { computed, ref } from 'vue';
import data from 'virtual:fortifications';
import FortificationSprite from './FortificationSprite.vue';

const { fortifications, sprites, atlasScale, gameVersion } = data;
const palisade = fortifications.find(({ id }) => id === 'palisade');
const combinations = [
  { id: 'sandbag-combined', label: 'Sandbag barricade + sandbagged trench', wall: 'sandbag-wall', trench: 'sandbagged' },
  { id: 'concrete-combined', label: 'Concrete palisade + concrete trench', wall: 'palisade', trench: 'concrete' },
];
const attacks = [['bullet', 'Bullets'], ['blast', 'Blast'], ['fragment', 'Fragments']];
const trenchSituations = [
  { id: 'incoming', label: 'Outside → inside', caption: 'The attack crosses the lip from open ground to a target in the trench.', source: 16, target: 65 },
  { id: 'outgoing', label: 'Inside → outside', caption: 'The attack starts in the trench and crosses the lip toward open ground.', source: 41, target: 84 },
  { id: 'shared', label: 'Same trench', caption: 'The attack and the target share an uninterrupted trench. The path never crosses a lip.', source: 39, target: 66 },
];
const wallSituations = [
  { id: 'across', label: 'Across the wall', caption: 'The attack crosses an intact wall. The target is within the cover’s reach.', source: 16, target: 78 },
  { id: 'same-side', label: 'Same side of the wall', caption: 'The attack and target are on the same side. The wall is behind them.', source: 16, target: 39 },
];
const combinedTravel = 2;
const combinedSituations = [{
  id: 'both', label: 'Across the wall into the trench',
  caption: 'The attack crosses the wall at the trench lip. The target is two tiles inside the trench.',
  source: 16, target: 75,
}];
const selectedId = ref('dug');
const attack = ref('bullet');
const situationId = ref('incoming');
const prone = ref(false);
const objectTarget = ref(false);
const showObject = computed(() => attack.value === 'blast' && objectTarget.value);
const travel = ref(3);
const combination = computed(() => combinations.find(({ id }) => id === selectedId.value));
const fortification = computed(() => fortifications.find(({ id }) => id === (combination.value?.trench || selectedId.value)));
const wall = computed(() => combination.value
  ? fortifications.find(({ id }) => id === combination.value.wall)
  : fortification.value.trench ? null : fortification.value);
const situations = computed(() => combination.value ? combinedSituations : fortification.value.trench ? trenchSituations : wallSituations);
const situation = computed(() => situations.value.find(({ id }) => id === situationId.value) || situations.value[0]);
const showTravel = computed(() => attack.value === 'bullet' && situationId.value === 'incoming');
const sourcePosition = computed(() => situation.value.source);
const targetPosition = computed(() => showTravel.value ? Math.min(74, 25 + travel.value * 12.5) : situation.value.target);
const columns = 8;
const rows = 4;
const wallLength = 3;
const trenchCells = computed(() => new Set(combination.value
  ? ['4,1', '5,1', '6,1', '7,1', '4,2', '7,2']
  : ['2,1', '3,1', '4,1', '5,1', '2,2', '5,2']));
const wallRows = computed(() => Array.from({ length: wallLength }, (_, row) => {
  const parts = wall.value?.joins;
  if (!parts) return [];
  const top = parts[row === 0 ? 'h0030s' : 'h3030s'];
  const bottom = parts[row === wallLength - 1 ? 'h3000n' : 'h3030n'];
  return [top, bottom && { ...bottom, offsetY: bottom.offsetY + 32 }];
}));
const corners = [
  [[-1, 0], [-1, -1], [0, -1]],
  [[1, 0], [1, 1], [0, 1]],
  [[0, -1], [1, -1], [1, 0]],
  [[0, 1], [-1, 1], [-1, 0]],
];
const tiles = computed(() => Array.from({ length: rows * columns }, (_, id) => {
  const x = id % columns;
  const y = Math.floor(id / columns);
  const trench = fortification.value.trench && trenchCells.value.has(`${x},${y}`);
  const rim = trench ? corners.flatMap((neighbors, index) => {
    const mask = neighbors.reduce((value, [dx, dy], bit) => value | (Number(trenchCells.value.has(`${x + dx},${y + dy}`)) << bit), 0);
    return fortification.value.corners[index][mask];
  }) : [];
  return { id, trench, rim, grass: sprites.grass[(x * 7 + y * 3 + x * y) % sprites.grass.length] };
}));
const formatPair = ([standing, lying]) => `${standing}% / ${lying}%`;
function trenchBulletCover(fort, distance, posture) {
  const fraction = Math.max(0, Math.min(1, (distance - fort.fadeFrom) / (fort.fullAt - fort.fadeFrom)));
  return Math.floor(fort.bullet[posture] * fraction);
}
const result = computed(() => {
  const fort = fortification.value;
  const kind = attack.value;
  const position = situation.value.id;
  if (showObject.value) {
    if (position === 'across' || position === 'both') return { label: 'Object blast damage', summary: 'Wall cover can apply',
      explanation: position === 'both'
        ? 'The wall can reduce damage to the crate. The crate uses its own blast resistance and receives no trench reduction.'
        : 'The blast crosses the wall. Damage to the crate also depends on its own blast resistance.' };
    return { label: 'Object blast damage', summary: fort.trench ? 'No trench reduction' : 'No wall cover',
      explanation: fort.trench
        ? 'Trench blast protection applies to people. The crate uses its own blast resistance, whether it sits inside or outside the trench.'
        : 'The blast reaches the crate without crossing the wall. The crate uses its own blast resistance.' };
  }
  const posture = prone.value ? 1 : 0;
  const cover = fort[kind][posture];
  const label = kind === 'blast' ? 'Blast damage taken' : 'Chance a fragment hit gets through';
  if (position === 'both') {
    const wallCover = wall.value[kind][posture];
    if (kind === 'bullet') return {
      label: 'Cover from both layers',
      summary: `${wallCover}% wall · ${trenchBulletCover(fort, combinedTravel, posture)}% trench`,
      explanation: 'The wall can intercept the shot first. A shot that reaches the target then takes the trench’s hit chance reduction at two tiles past the lip. Aim, angle, and penetration affect the wall check.',
    };
    return { label, value: Math.min(wallCover, cover),
      explanation: `Wall ${wallCover}% · Trench ${cover}%. The game uses the lower percentage when both protect the target.` };
  }
  if (kind === 'bullet') {
    if (position === 'incoming') {
      return { label: 'Reduction to hit chance', value: trenchBulletCover(fort, travel.value, posture),
        explanation: `For this shot across the trench lip, cover ramps up between ${fort.fadeFrom} and ${fort.fullAt} tiles of travel past the lip. Scoped cover reduction is excluded.` };
    }
    return position === 'across'
      ? { label: 'Configured bullet cover', value: cover, explanation: 'The wall can intercept crossing shots. The shot angle, aim point, and penetration affect the result.' }
      : { label: 'Reduction to hit chance from this cover', value: 0, explanation: 'This target gets no trench or wall cover against the shot shown.' };
  }
  if (position === 'outgoing') return { label, value: fort[kind][0],
    explanation: 'The trench contains part of the detonation. The outside target’s posture does not change this multiplier.' };
  if (position === 'incoming' || position === 'across') return { label, value: cover,
    explanation: kind === 'blast' ? 'This is the fraction of blast damage remaining after cover.' : 'This is the chance that an otherwise-valid fragment hit survives the cover check.' };
  return { label, value: 100, explanation: 'The attack shown receives no reduction from this trench or wall.' };
});
</script>

<style scoped>
.fortifications { max-width:1090px; margin:auto; display:grid; gap:24px; }
.fortifications h1,.fortifications h2,.fortifications p,.fortifications figure { margin:0; }
.fortifications h1 { font-size:clamp(2rem,5vw,3.4rem); font-weight:750; letter-spacing:-.04em; line-height:1.1; margin-bottom:7px; }
.fortifications h2 { font-size:1.2rem; line-height:1.3; }
.fortifications p,.fortifications figcaption { color:var(--color-text-soft); }
.fortification-layout { display:grid; grid-template-columns:minmax(225px,1fr) minmax(0,2.65fr); gap:var(--space-4); align-items:start; }
.fortification-controls,.fortification-scenario,.fortification-table {
  display:grid; gap:var(--space-3); padding:clamp(12px,2vw,22px); min-width:0;
  border:1px solid var(--color-border-control); border-radius:var(--radius-panel); background:var(--color-surface-panel);
}
.fortification-controls { grid-template-columns:minmax(0,1fr); }
.fortification-controls :is(select,input) { width:100%; min-width:0; margin-inline:0; }
.fortification-controls fieldset { min-width:0; padding:0; margin:0; border:0; }
.fortification-controls :is(legend,label) { font-weight:650; }
.fortification-controls legend { margin-bottom:4px; }
.fortification-controls select,.fortification-options button {
  min-height:36px; padding:5px 8px; font:inherit; color:inherit; background:var(--color-surface-control);
  border:1px solid var(--color-border-control); border-radius:var(--radius-control);
}
.fortification-controls select { text-overflow:ellipsis; }
.fortification-options { display:flex; flex-wrap:wrap; gap:4px; }
.fortification-options button { cursor:pointer; }
.fortification-options button[aria-pressed='true'] { color:var(--color-positive-outline); border-color:var(--color-positive-outline); background:#294535; }
.fortification-controls :focus-visible,.fortification-table-scroll:focus-visible { outline:2px solid var(--color-positive-outline); outline-offset:3px; }
.fortification-controls output { display:block; color:var(--color-positive-outline); font-weight:500; }
.fortification-controls input { accent-color:var(--color-positive-outline); }
.diagram-board {
  --path-y:50%;
  position:relative; aspect-ratio:8 / 4; overflow:hidden;
  border:1px solid #4b5a4a; border-radius:var(--radius-control);
  background:#405134;
}
.diagram-board.trench-board { --path-y:37.5%; }
.diagram-terrain {
  position:absolute; inset:0; display:grid;
  grid-template-columns:repeat(8,minmax(0,1fr));
  grid-template-rows:repeat(4,minmax(0,1fr));
}
.diagram-tile { position:relative; min-width:0; min-height:0; }
.diagram-trench-tile { background:#30281d; }
.diagram-tile:not(.diagram-trench-tile) { filter:brightness(1.25); }
.diagram-wall {
  position:absolute; left:50%; top:0; height:75%; width:12.5%; translate:-50% 0;
  display:grid; grid-auto-rows:1fr;
}
.diagram-wall-tile { position:relative; }
.diagram-path { position:absolute; top:var(--path-y); border-top:2px dashed #ffc46d; }
.diagram-path.bullet-path { border-top-style:solid; }
.diagram-path::after { content:''; position:absolute; right:0; top:-5px; width:8px; height:8px; border-top:2px solid #ffc46d; border-right:2px solid #ffc46d; rotate:45deg; }
.diagram-marker {
  position:absolute; top:var(--path-y); translate:-50% -25px; display:grid; justify-items:center;
  grid-template-rows:50px auto; align-items:center; white-space:nowrap; text-align:center;
}
.diagram-marker > span:last-child { background:#141e17; border-radius:3px; padding:2px 4px; font-size:clamp(.6rem,1.4vw,.8rem); }
.diagram-marker :deep(img) { filter:drop-shadow(0 1px 1px #000); }
.target-prone { rotate:90deg; }
.fortifications figcaption { margin-top:6px; font-size:.875rem; }
.fortification-result { display:grid; grid-template-columns:1fr auto; gap:4px 10px; align-items:center; padding:10px 12px; background:#1f2e24; border-radius:var(--radius-control); }
.fortification-result strong { color:var(--color-positive-outline); font-size:1.6rem; }
.fortification-result :is(meter,p) { grid-column:1 / -1; }
.fortification-result meter { width:100%; }
.fortification-result p { font-size:.875rem; }
.fortification-table-scroll { overflow-x:auto; }
.fortification-table table { width:100%; border-collapse:collapse; }
.fortification-table :is(th,td) { text-align:left; padding:6px 8px; border-bottom:1px solid var(--color-border-control); }
.fortification-table td { white-space:nowrap; }
.fortification-source { font-size:.85rem; }
.fortification-source a { color:var(--color-positive-outline); }
@media (max-width:680px) {
  .fortification-layout { grid-template-columns:minmax(0,1fr); }
}
</style>
