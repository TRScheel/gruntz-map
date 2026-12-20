<template>
  <main class="enemy-guide">
    <header class="enemy-hero">
      <p class="eyebrow">Enemies</p>
      <h1>{{ group.title }}</h1>
      <p>{{ group.intro }}</p>
    </header>

    <nav class="enemy-groups" aria-label="Enemy group">
      <a v-for="item in groupLinks" :key="item.id" :href="`/enemies/${item.id}`" :aria-current="item.id === groupId ? 'page' : undefined">{{ item.label }}</a>
    </nav>

    <section class="overview-strip" aria-label="Group overview">
      <article v-for="item in group.overview" :key="item[0]">
        <strong>{{ item[0] }}</strong>
        <p>{{ item[1] }}</p>
      </article>
    </section>

    <section v-if="group.bodyDamage" class="body-damage" aria-label="PAVN body damage and armor">
      <h2>Body damage and armor</h2>
      <p>{{ group.bodyDamage.summary }}</p>
      <div class="body-damage-table-wrap">
        <table>
          <thead><tr><th scope="col">Hit area</th><th scope="col">Damage capacity before spillover</th><th scope="col">Rifleman bullet armor</th></tr></thead>
          <tbody>
            <tr v-for="row in group.bodyDamage.rows" :key="row[0]">
              <th scope="row">{{ row[0] }}</th><td>{{ row[1] }}</td><td>{{ row[2] }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="body-damage-note">{{ group.bodyDamage.note }} <a href="/equipment/armor">Armor Explainer</a></p>
      <h3 class="body-damage-subhead">Armor by role</h3>
      <ul class="body-damage-roles"><li v-for="role in group.bodyDamage.roles" :key="role[0]"><strong>{{ role[0] }}:</strong> {{ role[1] }}</li></ul>
    </section>

    <section class="spawn-board" aria-label="Spawn mechanics">
      <h2>Spawn mechanics</h2>
      <article v-for="item in group.spawning" :key="item[0]">
        <h3>{{ item[0] }}</h3>
        <p>{{ item[1] }}</p>
      </article>
    </section>
    <p class="spawn-locations"><strong>Where they spawn:</strong> {{ group.spawnLocations }}</p>

    <section class="spawn-counts" aria-label="Spawn counts by player count">
      <div class="spawn-counts-heading">
        <div><h2>Spawn counts</h2><p>Estimates use the current number of living players.</p></div>
        <label>Players <input v-model.number="playerCount" type="number" min="0" max="200" step="1" /></label>
      </div>
      <div class="spawn-total" aria-live="polite">
        <strong>{{ combinedTotals.label }}</strong>
        <span>{{ combinedTotals.value }}</span>
        <small>{{ combinedTotals.detail }}</small>
      </div>
      <div class="spawn-count-grid">
        <article v-for="item in projectedSpawns" :key="item.label">
          <strong>{{ item.label }}</strong><span>{{ item.value }}</span><small>{{ item.detail }}</small>
        </article>
      </div>
    </section>

    <section class="unit-gallery" aria-label="Enemy roster">
      <article v-for="unit in group.units" :key="unit.id" class="enemy-card">
        <header class="enemy-card-header">
          <EnemyPortrait :sprite="sprites[unit.id]" />
          <div>
            <p class="unit-type">{{ unit.variants }}</p>
            <h2>{{ unit.name }}</h2>
            <div v-if="unit.roleKind || unit.combinations?.length" class="role-tags">
              <span v-if="unit.roleKind">{{ unit.roleKind }}</span>
              <span v-for="role in unit.combinations || []" :key="role">{{ role }}</span>
            </div>
          </div>
        </header>
        <ul class="stat-list"><li v-for="stat in unit.stats" :key="stat">{{ stat }}</li></ul>
        <p v-if="unit.note" class="unit-note">{{ unit.note }}</p>
        <div class="detail-pair">
          <section><h3>Behavior</h3><p v-for="fact in unit.behaviors" :key="fact">{{ fact }}</p></section>
          <section><h3>Role details</h3><p v-for="fact in unit.mechanics" :key="fact">{{ fact }}</p></section>
        </div>
      </article>
    </section>
  </main>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import EnemyPortrait from './EnemyPortrait.vue';
import { enemyGuideGroups } from './enemy-guide-data.js';

const props = defineProps({ group: { type: String, required: true } });
const groupLinks = [
  { id: 'incursion', label: 'Incursion' },
  { id: 'zombies', label: 'Zombies' },
  { id: 'anomalies', label: 'Anomalies' },
  { id: 'xenos', label: 'Xenos' },
];
const groupId = computed(() => props.group);
const group = computed(() => enemyGuideGroups[props.group] || enemyGuideGroups.incursion);
const playerCount = ref(10);
const wholePlayers = computed(() => Math.max(0, Math.floor(Number(playerCount.value) || 0)));
const cap = (value, maximum) => Math.min(value, maximum);
const combinedTotals = computed(() => {
  const players = wholePlayers.value;
  if (groupId.value === 'incursion') {
    const pressureGroups = Math.min(6, 2 + Math.floor(players / 10));
    const pressureSquads = pressureGroups * 2;
    const commandos = cap(1 + Math.floor(players / 10), 8);
    const engineerSquads = cap(2 + Math.floor(players / 5), 8);
    const assaultCommand = cap(4 + Math.floor(players / 2), 5);
    const extractionCommand = cap(4 + Math.floor(players / 3), 5);
    const assaultFlamers = cap(1 + Math.floor(players / 20), 3);
    const extractionFlamers = cap(1 + Math.floor(players / 15), 6);
    const assaultFixedTroops = assaultCommand * 10 + engineerSquads * 5 + assaultFlamers * 7 + commandos * 7;
    const extractionFixedTroops = extractionCommand * 10 + engineerSquads * 5 + extractionFlamers * 7 + commandos * 7;
    const pressureMin = pressureSquads * 10;
    const pressureMax = pressureSquads * 20;
    return {
      label: 'Approximate individual PAVN troops',
      value: `Assault: ${assaultFixedTroops + pressureMin}–${assaultFixedTroops + pressureMax} · Extraction: ${extractionFixedTroops + pressureMin}–${extractionFixedTroops + pressureMax}`,
      detail: 'Adds commander troops, engineers, flamers, commandos, and pressure groups. Commander squads cap at 5. Standard squads have 10, engineer squads 5, and flamer/commando squads 7. Pressure is conditional; at most 6 groups are active, with 2–4 squads per group.',
    };
  }
  if (groupId.value === 'zombies') {
    return {
      label: 'Ambient zombie pool targets',
      value: `Assault: ${700 + 50 * players} · Extraction: ${1000 + 100 * players}`,
      detail: 'These are maintained ambient-pool targets, not a count of every zombie source. Assault begins with 200 ambient zombies.',
    };
  }
  if (groupId.value === 'anomalies') {
    return {
      label: 'Combined anomaly population targets',
      value: `Assault: ${191 + 37 * players} · Containment: ${246 + 37 * players}`,
      detail: 'Skitters, venators, archons, and behemoths counted together for each phase.',
    };
  }
  return {
    label: 'Combined xeno population targets',
    value: `Preparation: ${61 + 9 * players} · Assault: ${91 + 10 * players} · Night reinforcements: ${12 + 2 * players} · Extraction lurkers: ${40 + 3 * players}`,
    detail: 'Drones and facehuggers counted together; the queen is included in preparation and assault.',
  };
});
const projections = {
  incursion: (players) => [
    { label: 'Wave Assault regular Commander', value: `${cap(4 + Math.floor(players / 2), 5)} squads`, detail: 'The regular Commander starts with 4 squads and adds one per 2 players, up to the 5-squad cap. This is separate from adversity groups.' },
    { label: 'Extraction regular Commander', value: `${cap(4 + Math.floor(players / 3), 5)} squads`, detail: 'The regular Commander starts with 4 squads and adds one per 3 players, up to the 5-squad cap. This is separate from adversity groups.' },
    { label: 'Player-focused adversity groups', value: `${Math.min(6, 2 + Math.floor(players / 10))} active groups · ${Math.min(6, 2 + Math.floor(players / 10)) * 2}–${Math.min(6, 2 + Math.floor(players / 10)) * 4} squads`, detail: 'A separate director targets an individual settled position. Assault waits for regular Commander first contact; Extraction does not. A player must stay within 12 tiles of their tracked anchor for 45 seconds in Assault or 30 seconds in Extraction. Two squads per group at first; escalation can raise that to four. One more active group per 10 players, capped at six.' },
    { label: 'Flamer squads', value: `${cap(1 + Math.floor(players / 20), 3)} assault · ${cap(1 + Math.floor(players / 15), 6)} extraction`, detail: 'Additional squads are capped by the mode.' },
    { label: 'Commando squads', value: `${cap(1 + Math.floor(players / 10), 8)}`, detail: 'Night-raid conditions apply.' },
  ],
  zombies: (players) => [
    { label: 'Assault ambient pool', value: `200 at start · target ${700 + 50 * players}`, detail: 'Maintained ambient population target. The 12-per-chunk limit applies to this pool’s roaming placement.' },
    { label: 'Extraction ambient pool', value: `Target ${1000 + 100 * players}`, detail: 'Maintained ambient population target. Extraction has no scheduled Assault wave rows.' },
    { label: 'Scheduled Assault waves', value: `${Math.min(Math.max(300, 50 * players), Math.max(150, 20 * players), Math.max(150, 10 * players))}–${Math.max(Math.max(300, 50 * players), Math.max(150, 20 * players), Math.max(150, 10 * players))} per batch`, detail: 'Timed entries at 0, 2, 4, 8, and 12 minutes; some times have more than one batch. Map and wave choose the exact size. Up to 10 zombies enter per second.' },
    { label: 'Player-focused adversity', value: `Up to ${Math.min(16, 4 + Math.floor(players / 5))} active groups`, detail: 'Separate from scheduled waves and present in both Assault and Extraction. The director tracks each player separately: one player can qualify by staying within 12 tiles of their tracked anchor for 60 seconds; no minimum player count is required. Groups have 20–30 zombies, come from unseen tunnel or route origins, and have a 2-minute cooldown. Four groups can be active at baseline, +1 per 5 players, up to 16. Stress can clear each player’s hotspot.' },
    { label: 'Awake population cap', value: '12,000 zombies', detail: 'About one-third of the cap is budgeted for each of timed waves, ambient zombies, and adversity groups. At the cap, new wave and adversity births wait; zombies already present are not removed.' },
  ],
  anomalies: (players) => [
    { label: 'Assault populations', value: `Skitters ${150 + 30 * players} · venators ${25 + 5 * players} · archons ${8 + players} · behemoths ${8 + players}`, detail: 'Targets before Containment.' },
    { label: 'Containment populations', value: `Skitters ${200 + 30 * players} · venators ${30 + 5 * players} · archons ${8 + players} · behemoths ${8 + players}`, detail: 'Population targets for Containment.' },
    { label: 'Assault skitter adversity', value: `Up to ${Math.min(6, 2 + Math.floor(players / 10))} active groups · 6–12 skitters each`, detail: 'One player is enough to qualify after staying within 12 tiles of their tracked anchor for 2 minutes; no minimum player count is required. One additional active group per 10 players, capped at six; 2-minute cooldown. Stress clears the hotspot at Stressed.' },
    { label: 'Containment venator adversity', value: `Up to ${Math.min(6, 3 + Math.floor(players / 5))} active groups · 4–8 venators each`, detail: 'One player is enough to qualify after staying within 12 tiles of their tracked anchor for 10 seconds; no minimum player count is required. One additional active group per 5 players, capped at six; 30-second cooldown. Stress clears the hotspot at Extremely Stressed.' },
  ],
  xenos: (players) => [
    { label: 'Preparation', value: `Drones ${30 + 5 * players} · facehuggers ${30 + 4 * players} · queen 1`, detail: 'Population targets.' },
    { label: 'Wave Assault', value: `Drones ${50 + 5 * players} · facehuggers ${40 + 5 * players} · queen 1`, detail: 'Population targets.' },
    { label: 'Night reinforcements', value: `Drones ${8 + players} · facehuggers ${4 + players}`, detail: 'The configured per-night scaling also applies.' },
    { label: 'Extraction lurkers', value: `${40 + 3 * players} facehuggers`, detail: 'Scattered around map-defined nest sites.' },
  ],
};
const projectedSpawns = computed(() => (projections[groupId.value] || (() => []))(wholePlayers.value));
const sprites = ref({});

onMounted(async () => {
  try {
    const response = await fetch('/api/enemy-sprites.json');
    if (!response.ok) throw new Error(`Enemy sprite request failed (${response.status}).`);
    sprites.value = await response.json();
  } catch (error) {
    console.error('Could not load enemy sprites:', error);
  }
});
</script>

<style scoped>
.enemy-guide { max-width: 1360px; margin: 0 auto; color: var(--color-text-primary); }
.enemy-hero { margin: 0 0 16px; }
.enemy-hero h1 { margin: 0 0 7px; font-size: clamp(2rem, 5vw, 3rem); }
.enemy-hero > p:last-child { max-width: 850px; margin: 0; color: var(--color-text-secondary); line-height: 1.5; }
.eyebrow { margin: 0 0 5px; color: var(--color-positive-outline); font-size: .78rem; font-weight: 750; letter-spacing: .09em; text-transform: uppercase; }
.enemy-groups { display: flex; gap: 7px; overflow-x: auto; margin-bottom: 14px; }
.enemy-groups a { flex: 0 0 auto; padding: 7px 10px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-control); color: var(--color-text-primary); text-decoration: none; }
.enemy-groups a[aria-current="page"] { border-color: var(--color-positive-outline); background: #203829; }
.overview-strip { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-bottom: 12px; }
.overview-strip article, .spawn-board article { min-width: 0; padding: 10px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-card); background: var(--color-surface-panel); }
.overview-strip strong { font-size: .82rem; }
.overview-strip p, .spawn-board p { margin: 4px 0 0; color: var(--color-text-secondary); font-size: .78rem; line-height: 1.4; }
.body-damage { margin: 12px 0; padding: 12px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-card); background: var(--color-surface-panel); }
.body-damage h2 { margin: 0 0 5px; font-size: 1rem; }
.body-damage > p { margin: 0 0 9px; color: var(--color-text-secondary); font-size: .8rem; line-height: 1.4; }
.body-damage-table-wrap { overflow-x: auto; }
.body-damage table { width: 100%; border-collapse: collapse; font-size: .8rem; text-align: left; }
.body-damage th, .body-damage td { padding: 7px 9px; border-bottom: 1px solid var(--color-border-divider); }
.body-damage thead th { color: var(--color-positive-outline); font-size: .73rem; }
.body-damage tbody th { font-weight: 650; }
.body-damage .body-damage-note { margin: 9px 0 0; }
.body-damage-subhead { margin: 12px 0 4px; color: var(--color-positive-outline); font-size: .82rem; }
.body-damage-roles { display: grid; gap: 4px; margin: 0; padding-left: 18px; color: var(--color-text-secondary); font-size: .78rem; line-height: 1.4; }
.spawn-board { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-bottom: 8px; }
.spawn-board > h2 { grid-column: 1 / -1; margin: 0; font-size: 1rem; }
.spawn-board h3 { margin: 0; color: var(--color-positive-outline); font-size: .82rem; }
.spawn-locations { margin: 0 0 12px; padding: 10px 12px; border-left: 3px solid var(--color-positive-outline); background: #18231c; color: var(--color-text-secondary); font-size: .84rem; line-height: 1.45; }
.spawn-locations strong { color: var(--color-text-primary); }
.spawn-counts { margin-bottom: 16px; padding: 12px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-card); background: var(--color-surface-panel); }
.spawn-counts-heading { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 10px; }
.spawn-counts-heading h2 { margin: 0; font-size: .95rem; }
.spawn-counts-heading p { margin: 3px 0 0; color: var(--color-text-secondary); font-size: .8rem; }
.spawn-counts-heading label { display: flex; align-items: center; gap: 8px; font-size: .82rem; font-weight: 650; }
.spawn-counts-heading input { width: 88px; min-height: 38px; padding: 6px 8px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-control); background: var(--color-surface-panel); color: var(--color-text-primary); font: inherit; }
.spawn-total { display: grid; gap: 4px; margin-bottom: 8px; padding: 11px 12px; border: 1px solid var(--color-positive-outline); border-radius: var(--radius-card); background: #1b3022; }
.spawn-total strong { font-size: .8rem; }
.spawn-total span { color: var(--color-positive-outline); font-size: 1rem; font-weight: 800; }
.spawn-total small { color: var(--color-text-secondary); font-size: .73rem; line-height: 1.35; }
.spawn-count-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.spawn-count-grid article { display: grid; gap: 4px; padding: 10px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-card); }
.spawn-count-grid strong { font-size: .78rem; }
.spawn-count-grid span { color: var(--color-positive-outline); font-size: .95rem; font-weight: 750; }
.spawn-count-grid small { color: var(--color-text-secondary); font-size: .73rem; line-height: 1.35; }
.unit-gallery { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.enemy-card { min-width: 0; padding: 13px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-card); background: var(--color-surface-panel); }
.enemy-card-header { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
.enemy-card-header :deep(.enemy-portrait) { width: 104px; height: 104px; flex: 0 0 auto; border: 1px solid var(--color-border-divider); border-radius: 10px; background: #101711; }
.enemy-card-header :deep(.enemy-portrait img), .enemy-card-header :deep(.enemy-portrait canvas) { width: 96px; height: 96px; }
.unit-type { margin: 0; color: var(--color-text-secondary); font-size: .72rem; line-height: 1.3; }
.enemy-card h2 { margin: 2px 0 0; font-size: 1.1rem; }
.role-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 5px; }
.role-tags span { padding: 3px 6px; border: 1px solid var(--color-border-divider); border-radius: 999px; color: var(--color-positive-outline); font-size: .68rem; }
.stat-list { display: flex; flex-wrap: wrap; gap: 5px; margin: 0 0 9px; padding: 0; list-style: none; }
.stat-list li { padding: 4px 7px; border: 1px solid var(--color-border-divider); border-radius: 999px; color: var(--color-text-primary); font-size: .76rem; line-height: 1.3; }
.unit-note { margin: 8px 0; padding: 8px; border-left: 2px solid var(--color-positive-outline); background: #1b281f; font-size: .8rem; line-height: 1.4; }
.detail-pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; padding-top: 8px; border-top: 1px solid var(--color-border-divider); }
.detail-pair h3 { margin: 0 0 5px; color: var(--color-positive-outline); font-size: .75rem; text-transform: uppercase; }
.detail-pair p { margin: 0 0 6px; color: var(--color-text-secondary); font-size: .8rem; line-height: 1.4; }
@media (max-width: 850px) { .overview-strip, .spawn-count-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 620px) { .overview-strip, .spawn-board, .spawn-count-grid, .unit-gallery, .detail-pair { grid-template-columns: minmax(0, 1fr); } .spawn-counts-heading { align-items: flex-start; } .enemy-card-header :deep(.enemy-portrait) { width: 76px; height: 76px; } .enemy-card-header :deep(.enemy-portrait img), .enemy-card-header :deep(.enemy-portrait canvas) { width: 68px; height: 68px; } }
</style>
