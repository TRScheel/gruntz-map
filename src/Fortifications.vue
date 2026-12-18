<template>
  <main class="fortifications">
    <header>
      <h1>{{ checkerboard ? 'Checkerboard' : 'Fortifications' }}</h1>
      <p v-if="checkerboard">Explore the fortification grid and incoming-fire scenarios.</p>
      <p v-else>Compare how trenches, barricades, full-height walls, and pillboxes affect incoming fire in Gruntz.</p>
    </header>

    <div class="fortification-layout">
      <section class="fortification-controls" aria-label="Compare fortification protection">
        <label for="fortification-type">Fortification</label>
        <select id="fortification-type" v-model="selectedId" @change="situationId = situations[0].id">
          <option v-for="entry in fortifications" :key="entry.id" :value="entry.id">{{ entry.label }}</option>
          <option :value="pillbox.id">{{ pillbox.label }}</option>
          <optgroup label="Barrier and trench">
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
          <input id="trench-travel" v-model.number="travel" type="range" min="0.5" max="4.5" step="1" />
        </template>
      </section>

      <section class="fortification-scenario" aria-labelledby="fortification-scenario-title">
        <h2 id="fortification-scenario-title">{{ situation.label }}</h2>
        <figure class="fortification-diagram">
          <div class="diagram-board" :style="{ '--columns': columns, '--rows': rows }" aria-hidden="true">
            <div class="diagram-terrain">
              <span v-for="tile in tiles" :key="tile.id" class="diagram-tile" :class="{ 'diagram-trench-tile': tile.trench }">
                <FortificationSprite :sprite="tile.trench ? fortification.sprite : tile.grass" :atlas-scale="atlasScale" fit="tile" />
                <FortificationSprite v-for="(piece, index) in tile.rim" :key="index" :sprite="piece" :atlas-scale="atlasScale" fit="overlay" />
              </span>
            </div>
            <div v-if="wall" class="diagram-wall" :style="wallStyle">
              <div v-for="(halves, index) in wallRows" :key="index" class="diagram-wall-tile">
                <FortificationSprite v-for="(half, side) in halves" :key="side" :sprite="half" :atlas-scale="atlasScale" fit="overlay" />
              </div>
            </div>
            <div v-if="showPillbox" class="diagram-pillbox" :style="pillboxStyle">
              <FortificationSprite :sprite="pillbox.interior" :atlas-scale="atlasScale" fit="overlay" />
            </div>
            <div class="diagram-grid"></div>
            <div v-if="showPillbox" class="diagram-pillbox-edge"
              :class="{ 'open-edge': situation.kind === 'Passage', 'solid-edge': situation.kind === 'Wall' }" :style="pillboxEdgeStyle"></div>
            <div class="diagram-path" :class="{ 'bullet-path': attack === 'bullet', 'reverse-path': scene.from > scene.to, 'blocked-path': wallStopsShot }"
              :style="pathStyle"></div>
            <div class="diagram-marker diagram-source" :style="pointStyle(scene.from, scene.y)">
              <div class="diagram-marker-art">
                <FortificationSprite :sprite="attack === 'bullet' ? sprites.rifle : sprites.grenade" :atlas-scale="atlasScale" fit="center" />
              </div>
              <span>{{ attack === 'bullet' ? 'Shooter' : 'Detonation' }}</span>
            </div>
            <div class="diagram-marker diagram-target" :style="pointStyle(scene.to, scene.y)">
              <div class="diagram-marker-art" :class="{ 'target-prone': prone && !showObject }">
                <FortificationSprite :sprite="showObject ? sprites.crate : sprites.target" :atlas-scale="atlasScale" fit="center" />
              </div>
              <span>{{ showObject ? 'Supply crate' : prone ? 'Prone target' : 'Standing target' }}</span>
            </div>
          </div>
          <figcaption>{{ showObject ? situation.caption.replace('target', 'crate') : situation.caption }}{{ showPillbox ? ' The roof is shown in cutaway.' : '' }}</figcaption>
        </figure>
        <div class="fortification-result" aria-live="polite">
          <span>{{ result.label }}</span>
          <strong>{{ result.summary ?? `${result.value}%` }}</strong>
          <meter v-if="result.value !== undefined" min="0" max="100" :value="result.value" :aria-label="result.label" />
          <p>{{ result.explanation }}</p>
        </div>
      </section>
    </div>

    <section v-if="!checkerboard" class="fortification-table" aria-labelledby="fortification-reference-title">
      <h2 id="fortification-reference-title">Protection by fortification</h2>
      <p>Each pair shows standing then prone. Trench bullet cover is shown at full strength. For a concrete palisade, the attack must cross its full-height wall edge within {{ palisade.reach }} tiles of the target. This table includes every fortification in the installed definitions with a person-cover rule.</p>
      <div class="fortification-table-scroll" tabindex="0" role="region" aria-label="Fortification comparison table">
        <table>
          <thead>
            <tr><th scope="col">Fortification</th><th scope="col">Bullet cover</th><th scope="col">Blast taken</th><th scope="col">Fragment hit gets through</th></tr>
          </thead>
          <tbody>
            <tr v-for="entry in protectionRows" :key="entry.id">
              <th scope="row">{{ entry.label }}</th>
              <td>{{ entry.bulletLabel || formatPair(entry.bullet) }}</td>
              <td>{{ formatPair(entry.blast) }}</td>
              <td>{{ formatPair(entry.fragment) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>These are the stance-specific person-cover and blast-shelter values. The game also gives some structures a generic cover rating, shown separately below; that rating is not a damage multiplier.</p>
      <p>Trenches protect people, not equipment or buildings. An M60 in a trench still takes damage by its own rules, but its explosion can be contained by the trench before reaching people outside. When the blast reaches a person in another trench arm, that person's shelter can apply if the blast path leaves the trench and then reaches them.</p>
      <p class="fortification-source">Values from Gruntz {{ gameVersion }}. <a href="https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-a679310ba.1700/">Gruntz notes on blast cover and knockback</a> · <a href="https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-e09770393.1748/">Pillbox mechanics</a></p>
    </section>

    <section v-if="!checkerboard" class="fortification-table" aria-labelledby="barricade-cover-title">
      <h2 id="barricade-cover-title">Generic cover objects and durability</h2>
      <p>The wooden and metal barricades have <strong>85 Cover</strong>; a hedgehog has <strong>35 Cover</strong>. This is a randomized per-shot interception ceiling, not a damage reduction. The code caps the interception chance at the rating, then can lower it using adjusted projectile distance, effective accuracy, and scope. The hedgehog’s 35 means an eligible shot can be stopped on that cover check no more than 35% of the time; it does not mean 35% less damage after a hit. Edge-mounted barricades also depend on the shot crossing the edge and its direction.</p>
      <div class="fortification-table-scroll" tabindex="0" role="region" aria-label="Barricade cover and durability comparison">
        <table>
          <thead>
            <tr><th scope="col">Cover object</th><th scope="col">Cover rating</th><th scope="col">Health</th><th scope="col">Declared damage modifiers to the object</th></tr>
          </thead>
          <tbody>
            <tr v-for="entry in coverObjectProfiles" :key="entry.id">
              <th scope="row">{{ entry.label }}</th>
              <td>{{ entry.cover }}</td>
              <td>{{ entry.health }} HP</td>
              <td>{{ damageModifierSummary(entry) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>Damage modifiers in this table describe damage received by the object itself. For example, the composite metal upgrade takes 50% of listed bullet and blast damage. A missing modifier is left unreported here because the installed definitions don’t state an explicit value for that damage type. A generic Cover value is not stance-specific person cover and does not apply as a damage multiplier.</p>
      <p>Portable composite barricades, deployed folding barricades, sandbag barricades, and the concrete palisade also define generic cover ratings. Their person-specific protection remains in the first table. Handrails have neither a generic cover rating nor a person-cover rule.</p>
      <p class="fortification-source">Definition values from Gruntz {{ gameVersion }}. <a href="https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-07ad8b5c4.1550/">Developer note describing how the Cover rating catches rounds</a></p>
    </section>

    <section v-if="!checkerboard" class="fortification-table" aria-labelledby="wire-mine-title">
      <h2 id="wire-mine-title">Wire and mines</h2>
      <p>Wire applies its hazard when a person crosses its tile. Damage and extra crossing time change with walking, running, or going prone.</p>
      <div class="fortification-table-scroll" tabindex="0" role="region" aria-label="Wire damage and movement effects">
        <table>
          <thead><tr><th scope="col">Wire</th><th scope="col">Damage per tile<br>walk / run / prone</th><th scope="col">Extra crossing time<br>walk / run / prone</th><th scope="col">Other effects per crossing</th><th scope="col">Health</th></tr></thead>
          <tbody>
            <tr v-for="wire in wireProfiles" :key="wire.id">
              <th scope="row">{{ wire.label }}</th>
              <td>{{ formatAmount(wire.damage.walk) }} / {{ formatAmount(wire.damage.run) }} / {{ formatAmount(wire.damage.prone) }}</td>
              <td>+{{ wire.extraStepTime.walk }}% / +{{ wire.extraStepTime.run }}% / +{{ wire.extraStepTime.prone }}%</td>
              <td>{{ wire.woundChance ? `${wire.woundChance}% bleed roll` : '—' }}{{ wire.embedChance ? ` · ${wire.embedChance}% shrapnel embed roll` : '' }}</td>
              <td>{{ formatAmount(wire.health) }} HP</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="mineProfile" class="mechanic-note"><strong>Landmine:</strong> {{ mineProfile.trigger }}. It takes {{ mineProfile.damageTaken.bullet }}% bullet, {{ mineProfile.damageTaken.blast }}% blast, and {{ mineProfile.damageTaken.fire }}% fire damage; blast damage cannot trigger it. The preparation version has no trip, break, or explosion components. Mines have no tile-hazard path cost, so routing does not treat them like wire. The inspected code does not establish whether enemy AI can detect or deliberately avoid mines.</p>
      <p class="fortification-source">Wire and mine values come from installed definitions and their movement, hazard, and projectile code in Gruntz {{ gameVersion }}. PAVN wire-clearing behavior is described in the <a href="https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-333772d15.1722/">wire-clearing changelog</a>.</p>
    </section>
  </main>
</template>

<script setup>
import { computed, ref } from 'vue';
import data from 'virtual:fortifications';
import FortificationSprite from './FortificationSprite.vue';

defineProps({ checkerboard: Boolean });

const { fortifications, additionalCovers, coverObjectProfiles, wireProfiles, mineProfile, pillbox, sprites, atlasScale, gameVersion } = data;
const palisade = fortifications.find(({ id }) => id === 'palisade');
const combinations = [
  { id: 'sandbag-combined', label: 'Sandbag barricade + sandbagged trench', wall: 'sandbag-wall', trench: 'sandbagged' },
  { id: 'concrete-combined', label: 'Concrete palisade + concrete trench', wall: 'palisade', trench: 'concrete' },
];
const attacks = [['bullet', 'Bullets'], ['blast', 'Blast'], ['fragment', 'Fragments']];
const columns = 8;
const wallLength = 3;
const wallEdge = 4;
const trenchLip = 2;
const attackRow = 1.5;
const combinedTarget = 6.5;
const combinedTravel = combinedTarget - wallEdge;
const pillboxOrigin = { x: 3, y: 2 };
const trenchSituations = [
  { id: 'incoming', label: 'Outside → inside', caption: 'The attack crosses the lip from open ground to a target in the trench.', from: 1.5, to: 4.5 },
  { id: 'outgoing', label: 'Inside → outside', caption: 'The attack starts in the trench and crosses the lip toward open ground.', from: 4.5, to: 1.5 },
  { id: 'shared', label: 'Same trench', caption: 'The attack and the target share an uninterrupted trench. The path never crosses a lip.', from: 2.5, to: 5.5 },
];
const wallSituations = [
  { id: 'across', label: 'Across the barrier', caption: 'The attack crosses the barrier edge. The target is within the cover’s reach.', from: 1.5, to: 6.5 },
  { id: 'same-side', label: 'Same side of the barrier', caption: 'The attack and target are on the same side. The barrier is behind them.', from: 1.5, to: 3.5 },
];
const combinedSituations = [{
  id: 'both', label: 'Across the barrier into the trench',
  caption: `The attack crosses the barrier at the trench lip. The target is ${combinedTravel} tiles inside the trench.`,
  from: 1.5, to: combinedTarget,
}];
const pillboxSituations = [
  { id: 'pillbox-slit', label: 'Through a firing slit', caption: 'The attack crosses a firing slit to reach the target inside.', kind: 'Slit', side: 'west' },
  { id: 'pillbox-solid', label: 'Across a solid wall', caption: 'The attack meets an intact solid edge of the pillbox.', kind: 'Wall', side: 'east' },
  { id: 'pillbox-entrance', label: 'Through the entrance', caption: 'The attack reaches the target through the open passage.', kind: 'Passage', side: 'east' },
].map((entry) => {
  const part = pillbox.parts.find(({ kind, side }) => kind === entry.kind && side === entry.side);
  const west = part.side === 'west';
  const edge = pillboxOrigin.x + part.x + Number(!west);
  const row = pillboxOrigin.y + part.y;
  return { ...entry, from: west ? 1.5 : 6.5, to: edge + (west ? 0.5 : -0.5), y: row + 0.5, edge, row };
});
const protectionRows = [...fortifications,
  { ...pillbox.slit, id: 'pillbox-slit', label: 'Pillbox firing slit' },
  { ...pillbox.solid, id: 'pillbox-solid', label: 'Solid pillbox wall', bulletLabel: 'Solid edge' },
  ...additionalCovers,
];
const selectedId = ref('dug');
const attack = ref('bullet');
const situationId = ref('incoming');
const prone = ref(false);
const objectTarget = ref(false);
const showObject = computed(() => attack.value === 'blast' && objectTarget.value);
const travel = ref(3.5);
const combination = computed(() => combinations.find(({ id }) => id === selectedId.value));
const showPillbox = computed(() => selectedId.value === pillbox.id);
const fortification = computed(() => fortifications.find(({ id }) => id === (combination.value?.trench || selectedId.value)));
const wall = computed(() => {
  if (combination.value) return fortifications.find(({ id }) => id === combination.value.wall);
  return fortification.value?.trench ? null : fortification.value;
});
const situations = computed(() => {
  if (showPillbox.value) return pillboxSituations;
  if (combination.value) return combinedSituations;
  return fortification.value.trench ? trenchSituations : wallSituations;
});
const situation = computed(() => situations.value.find(({ id }) => id === situationId.value) || situations.value[0]);
const showTravel = computed(() => attack.value === 'bullet' && situation.value.id === 'incoming');
const rows = computed(() => showPillbox.value ? 5 : 4);
const scene = computed(() => ({
  from: situation.value.from,
  to: showTravel.value ? trenchLip + travel.value : situation.value.to,
  y: situation.value.y ?? attackRow,
}));
const columnPercent = (tiles) => `${tiles / columns * 100}%`;
const rowPercent = (tiles) => `${tiles / rows.value * 100}%`;
const pointStyle = (x, y) => ({ left: columnPercent(x), top: rowPercent(y) });
const wallStopsShot = computed(() => attack.value === 'bullet' && situation.value.id === 'pillbox-solid');
const pathStyle = computed(() => {
  const { from, to, y } = scene.value;
  const end = wallStopsShot.value ? situation.value.edge : to;
  return { ...pointStyle(Math.min(from, end), y), width: columnPercent(Math.abs(end - from)) };
});
const wallStyle = computed(() => ({ ...pointStyle(wallEdge, 0), width: columnPercent(1), height: rowPercent(wallLength) }));
const pillboxStyle = computed(() => ({
  ...pointStyle(pillboxOrigin.x, pillboxOrigin.y),
  width: columnPercent(pillbox.width), height: rowPercent(pillbox.height),
}));
const pillboxEdgeStyle = computed(() => ({ ...pointStyle(situation.value.edge, situation.value.row), height: rowPercent(1) }));
const trenchCells = computed(() => {
  const left = combination.value ? wallEdge : trenchLip;
  const right = 6;
  return new Set([...Array.from({ length: right - left + 1 }, (_, index) => `${left + index},1`),
    `${left},2`, `${right},2`]);
});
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
const tiles = computed(() => Array.from({ length: rows.value * columns }, (_, id) => {
  const x = id % columns;
  const y = Math.floor(id / columns);
  const trench = fortification.value?.trench && trenchCells.value.has(`${x},${y}`);
  const rim = trench ? corners.flatMap((neighbors, index) => {
    const mask = neighbors.reduce((value, [dx, dy], bit) => value | (Number(trenchCells.value.has(`${x + dx},${y + dy}`)) << bit), 0);
    return fortification.value.corners[index][mask];
  }) : [];
  return { id, trench, rim, grass: sprites.grass[(x * 7 + y * 3 + x * y) % sprites.grass.length] };
}));
const formatPair = ([standing, lying]) => `${standing}% / ${lying}%`;
const formatAmount = (value) => Number.isInteger(value) ? value : value.toFixed(1);
const damageModifierSummary = ({ damageTaken }) => {
  const labels = { bullet: 'bullet', blast: 'blast', melee: 'melee', fire: 'fire' };
  const entries = Object.entries(labels).filter(([key]) => damageTaken[key] != null)
    .map(([key, label]) => `${label} ${damageTaken[key]}%`);
  return entries.length ? entries.join(' · ') : 'No explicit modifiers';
};
function trenchBulletCover(fort, distance, posture) {
  const fraction = Math.max(0, Math.min(1, (distance - fort.fadeFrom) / (fort.fullAt - fort.fadeFrom)));
  return Math.floor(fort.bullet[posture] * fraction);
}
const result = computed(() => {
  const fort = fortification.value;
  const kind = attack.value;
  const position = situation.value.id;
  if (showPillbox.value) {
    if (position === 'pillbox-entrance') return {
      label: 'Entrance cover', summary: 'Open passage',
      explanation: 'The open passage gives no edge cover. Pillbox roof and room effects are separate from the opening.',
    };
    const isSlit = position === 'pillbox-slit';
    const edge = isSlit ? pillbox.slit : pillbox.solid;
    if (showObject.value) return {
      label: 'Object blast damage', summary: 'Pillbox edge cover can apply',
      explanation: 'The blast crosses a pillbox edge. Damage to the crate also depends on its own blast resistance.',
    };
    if (kind === 'bullet' && !isSlit) return {
      label: 'Bullet path', summary: 'Solid wall',
      explanation: 'The intact wall stops the round. Shots that cross a slit use its own cover check.',
    };
    const posture = prone.value ? 1 : 0;
    return {
      label: { bullet: 'Configured bullet cover', blast: 'Crossing blast multiplier', fragment: 'Configured fragment transmission' }[kind],
      value: edge[kind][posture],
      explanation: kind === 'bullet'
        ? 'This is the cover configured for the firing slit. Shot angle, aim point, and penetration affect the result.'
        : 'This value is for the crossed edge. The pillbox roof and room can affect an actual detonation separately.',
    };
  }
  if (showObject.value) {
    if (position === 'across' || position === 'both') return { label: 'Object blast damage', summary: 'Barrier cover can apply',
      explanation: position === 'both'
        ? 'The barrier can reduce damage to the crate. The crate uses its own blast resistance and receives no trench reduction.'
        : 'The blast crosses the barrier. Damage to the crate also depends on its own blast resistance.' };
    return { label: 'Object blast damage', summary: fort.trench ? 'No trench reduction' : 'No barrier cover',
      explanation: fort.trench
        ? 'Trench blast protection applies to people. The crate uses its own blast resistance, whether it sits inside or outside the trench.'
        : 'The blast reaches the crate without crossing the barrier. The crate uses its own blast resistance.' };
  }
  const posture = prone.value ? 1 : 0;
  const cover = fort[kind][posture];
  const label = kind === 'blast' ? 'Blast damage taken' : 'Chance a fragment hit gets through';
  if (position === 'both') {
    const barrierCover = wall.value[kind][posture];
    if (kind === 'bullet') return {
      label: 'Cover from both layers',
      summary: `${barrierCover}% barrier · ${trenchBulletCover(fort, combinedTravel, posture)}% trench`,
      explanation: `The barrier can intercept the shot first. A shot that reaches the target then takes the trench’s hit chance reduction at ${combinedTravel} tiles past the lip. Aim, angle, and penetration affect the edge check.`,
    };
    return { label, value: Math.min(barrierCover, cover),
      explanation: `Barrier ${barrierCover}% · Trench ${cover}%. The game uses the lower percentage when both protect the target.` };
  }
  if (kind === 'bullet') {
    if (position === 'incoming') {
      return { label: 'Reduction to hit chance', value: trenchBulletCover(fort, travel.value, posture),
        explanation: `For this shot across the trench lip, cover ramps up between ${fort.fadeFrom} and ${fort.fullAt} tiles of travel past the lip. Scoped cover reduction is excluded.` };
    }
    return position === 'across'
      ? { label: 'Configured bullet cover', value: cover, explanation: 'The barrier can intercept crossing shots. The shot angle, aim point, and penetration affect the result.' }
      : { label: 'Reduction to hit chance from this cover', value: 0, explanation: 'This target gets no trench or barrier cover against the shot shown.' };
  }
  if (position === 'outgoing') return { label, value: fort[kind][0],
    explanation: 'The trench contains part of the detonation. The outside target’s posture does not change this multiplier.' };
  if (position === 'incoming' || position === 'across') return { label, value: cover,
    explanation: kind === 'blast' ? 'This is the fraction of blast damage remaining after cover.' : 'This is the chance that an otherwise-valid fragment hit survives the cover check.' };
  return { label, value: 100, explanation: 'The attack shown receives no reduction from this trench or barrier.' };
});
</script>

<style scoped>
.fortifications { max-width:1090px; margin:auto; display:grid; gap:24px; }
.fortifications h1,.fortifications h2,.fortifications p,.fortifications figure { margin:0; }
.fortifications h1 { font-size:clamp(2rem,5vw,3.4rem); font-weight:750; letter-spacing:-.04em; line-height:1.1; margin-bottom:7px; }
.fortifications h2 { font-size:1.2rem; line-height:1.3; }
.fortifications p,.fortifications figcaption { color:var(--color-text-soft); }
.fortification-layout { display:grid; grid-template-columns:minmax(225px,1fr) minmax(0,2.65fr); gap:var(--space-4); align-items:stretch; }
.fortification-controls,.fortification-scenario,.fortification-table {
  display:grid; gap:var(--space-3); padding:clamp(12px,2vw,22px); min-width:0;
  border:1px solid var(--color-border-control); border-radius:var(--radius-panel); background:var(--color-surface-panel);
}
.fortification-controls { grid-template-columns:minmax(0,1fr); align-content:start; }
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
  position:relative; aspect-ratio:var(--columns) / var(--rows); overflow:hidden;
  outline:1px solid #4b5a4a; outline-offset:-1px; border-radius:var(--radius-control);
  background:#405134;
}
.diagram-terrain {
  position:absolute; inset:0; display:grid;
  grid-template-columns:repeat(var(--columns),minmax(0,1fr));
  grid-template-rows:repeat(var(--rows),minmax(0,1fr));
}
.diagram-tile { position:relative; min-width:0; min-height:0; }
.diagram-trench-tile { background:#30281d; }
.diagram-tile:not(.diagram-trench-tile) { filter:brightness(1.25); }
.diagram-wall { position:absolute; translate:-50% 0; display:grid; grid-auto-rows:1fr; }
.diagram-wall-tile { position:relative; }
.diagram-pillbox { position:absolute; }
.diagram-grid {
  position:absolute; inset:0; pointer-events:none;
  background-image:
    linear-gradient(to right, #e1f1cf70 1px, transparent 1px calc(100% - 1px), #101611b3 calc(100% - 1px)),
    linear-gradient(to bottom, #e1f1cf70 1px, transparent 1px calc(100% - 1px), #101611b3 calc(100% - 1px));
  background-size:calc(100% / var(--columns)) calc(100% / var(--rows));
}
.diagram-pillbox-edge {
  position:absolute; width:2px; translate:-50% 0;
  background:repeating-linear-gradient(to bottom,#ffc46d 0 4px,transparent 4px 8px);
}
.diagram-pillbox-edge.solid-edge { background:#ffc46d; }
.diagram-pillbox-edge.open-edge { background:linear-gradient(to bottom,#c2f3b7 16%,transparent 16% 84%,#c2f3b7 84%); }
.diagram-path { position:absolute; border-top:2px dashed #ffc46d; translate:0 -50%; }
.diagram-path.bullet-path { border-top-style:solid; }
.diagram-path::after { content:''; position:absolute; right:1px; top:-5px; width:8px; height:8px; border-top:2px solid #ffc46d; border-right:2px solid #ffc46d; rotate:45deg; }
.diagram-path.reverse-path::after { right:auto; left:1px; rotate:225deg; }
.diagram-path.blocked-path::after { display:none; }
.diagram-marker {
  position:absolute; translate:-50% -50%; width:min(9%,54px); aspect-ratio:1; text-align:center;
}
.diagram-marker-art { position:absolute; inset:0; display:grid; place-items:center; filter:drop-shadow(0 1px 1px #000); }
.diagram-marker > span { position:absolute; left:50%; top:100%; translate:-50% 0; white-space:nowrap; background:#141e17; border-radius:3px; padding:2px 4px; font-size:clamp(.6rem,1.4vw,.8rem); }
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
