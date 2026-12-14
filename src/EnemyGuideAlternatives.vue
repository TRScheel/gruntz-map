<template>
  <main class="enemy-options" :class="`layout-${variant}`">
    <header class="options-head">
      <div>
        <p class="eyebrow">Enemy guide layouts</p>
        <h1>{{ layoutNames[variant - 1] }}</h1>
        <p class="layout-description">{{ layoutDescriptions[variant - 1] }}</p>
      </div>
      <nav class="layout-switch" aria-label="Compare enemy guide layouts">
        <a v-for="number in 3" :key="number" :href="`/enemies${number}`" :aria-current="number === variant ? 'page' : undefined">Option {{ number }}</a>
        <a href="/enemies/incursion">Current guide</a>
      </nav>
    </header>

    <nav v-if="variant < 3" class="group-switch" aria-label="Enemy groups">
        <button v-for="(group, id) in groups" :key="id" type="button" :aria-pressed="activeId === id" @click="chooseGroup(id)">{{ group.label }}</button>
    </nav>
    <nav v-else class="group-switch anchor-switch" aria-label="Jump to enemy group">
      <a v-for="(group, id) in groups" :key="id" :href="`#group-${id}`">{{ group.label }}</a>
    </nav>

    <template v-if="variant === 1">
      <section class="group-intro table-intro">
        <div><p class="eyebrow">{{ activeGroup.subtitle }}</p><h2>{{ activeGroup.title }}</h2><p>{{ activeGroup.intro }}</p></div>
        <label class="find"><span>Find a unit</span><input v-model.trim="query" type="search" placeholder="Name, stat, behavior" /></label>
      </section>
      <section class="group-notes"><h2>Group notes</h2><div class="note-grid"><p v-for="item in activeGroup.overview" :key="item[0]"><strong>{{ item[0] }}:</strong> {{ item[1] }}</p></div></section>
      <section class="spawn-table" aria-label="Spawn mechanics">
        <h2>Spawn mechanics</h2>
        <div v-for="item in activeGroup.spawning" :key="item[0]" class="spawn-row"><strong>{{ item[0] }}</strong><span>{{ item[1] }}</span></div>
      </section>
      <p class="spawn-locations"><strong>Where they spawn:</strong> {{ activeGroup.spawnLocations }}</p>
      <section class="table-wrap" aria-label="Enemy roster">
        <table>
          <thead><tr><th>Unit</th><th>Numbers</th><th>Details</th></tr></thead>
          <tbody>
            <tr v-for="unit in filteredUnits(activeGroup)" :key="unit.id">
              <td><div class="unit-cell"><EnemyPortrait :sprite="sprites[unit.id]" /><div><small>{{ unit.variants }}</small><strong>{{ unit.name }}</strong><span v-if="unit.roleKind">{{ unit.roleKind }}</span><span v-for="role in unit.combinations || []" :key="role">{{ role }}</span></div></div></td>
              <td><ul class="stat-list"><li v-for="stat in unit.stats" :key="stat">{{ stat }}</li></ul><p v-if="unit.note" class="unit-note">{{ unit.note }}</p></td>
              <td><div class="detail-pair always-visible"><div><h3>Behavior</h3><p v-for="fact in unit.behaviors" :key="fact">{{ fact }}</p></div><div><h3>Role details</h3><p v-for="fact in unit.mechanics" :key="fact">{{ fact }}</p></div></div></td>
            </tr>
            <tr v-if="!filteredUnits(activeGroup).length"><td colspan="3" class="empty">No matching units.</td></tr>
          </tbody>
        </table>
      </section>
    </template>

    <template v-else-if="variant === 2">
      <section class="group-intro gallery-intro">
        <div><p class="eyebrow">{{ activeGroup.subtitle }}</p><h2>{{ activeGroup.title }}</h2><p>{{ activeGroup.intro }}</p></div>
      </section>
      <section class="overview-strip" aria-label="Group notes">
        <article v-for="item in activeGroup.overview" :key="item[0]"><strong>{{ item[0] }}</strong><p>{{ item[1] }}</p></article>
      </section>
      <section class="spawn-board" aria-label="Spawn mechanics">
        <header><p class="eyebrow">Spawn mechanics</p><span>{{ activeGroup.spawning.length }} rules</span></header>
        <article v-for="item in activeGroup.spawning" :key="item[0]"><h3>{{ item[0] }}</h3><p>{{ item[1] }}</p></article>
      </section>
      <p class="spawn-locations"><strong>Where they spawn:</strong> {{ activeGroup.spawnLocations }}</p>
      <section class="spawn-counts" aria-label="Spawn counts by player count">
        <div class="spawn-counts-heading"><div><h3>Spawn counts</h3><p>Estimate at the current living-player count.</p></div><label>Players <input v-model.number="playerCount" type="number" min="0" max="200" step="1" /></label></div>
        <div class="spawn-count-grid"><article v-for="item in projectedSpawns" :key="item.label"><strong>{{ item.label }}</strong><span>{{ item.value }}</span><small>{{ item.detail }}</small></article></div>
      </section>
      <section class="unit-gallery" aria-label="Enemy roster">
        <article v-for="unit in activeGroup.units" :key="unit.id" class="gallery-card">
          <header><EnemyPortrait :sprite="sprites[unit.id]" /><div><small>{{ unit.variants }}</small><h3>{{ unit.name }}</h3><div class="role-tags"><span v-if="unit.roleKind">{{ unit.roleKind }}</span><span v-for="role in unit.combinations || []" :key="role">{{ role }}</span></div></div></header>
          <ul class="stat-list"><li v-for="stat in unit.stats" :key="stat">{{ stat }}</li></ul>
          <p v-if="unit.note" class="unit-note">{{ unit.note }}</p>
          <div class="detail-pair always-visible"><div><h4>Behavior</h4><p v-for="fact in unit.behaviors" :key="fact">{{ fact }}</p></div><div><h4>Role details</h4><p v-for="fact in unit.mechanics" :key="fact">{{ fact }}</p></div></div>
        </article>
      </section>
    </template>

    <template v-else>
      <section v-for="(group, id) in groups" :id="`group-${id}`" :key="id" class="briefing-group">
        <header class="briefing-heading"><div><p class="eyebrow">{{ group.subtitle }}</p><h2>{{ group.title }}</h2><p>{{ group.intro }}</p></div><label class="find"><span>Find a unit</span><input v-model.trim="queries[id]" type="search" placeholder="Name or stat" /></label></header>
        <div class="briefing-spawn"><strong>Spawn</strong><span v-for="item in group.spawning" :key="item[0]"><b>{{ item[0] }}:</b> {{ item[1] }}</span></div>
        <p class="spawn-locations"><strong>Where they spawn:</strong> {{ group.spawnLocations }}</p>
        <div class="briefing-notes"><strong>Group notes</strong><div><p v-for="item in group.overview" :key="item[0]"><b>{{ item[0] }}:</b> {{ item[1] }}</p></div></div>
        <div class="briefing-roster">
          <article v-for="unit in filteredUnits(group, queries[id])" :key="unit.id" class="briefing-unit">
            <header><EnemyPortrait :sprite="sprites[unit.id]" /><span class="briefing-name"><small>{{ unit.variants }}</small><strong>{{ unit.name }}</strong><span v-if="unit.roleKind">{{ unit.roleKind }}</span><span v-for="role in unit.combinations || []" :key="role">{{ role }}</span></span><span class="summary-stats">{{ unit.stats.join(' · ') }}</span></header>
            <div class="briefing-detail"><p v-if="unit.note" class="unit-note">{{ unit.note }}</p><div class="detail-pair"><div><h3>Behavior</h3><p v-for="fact in unit.behaviors" :key="fact">{{ fact }}</p></div><div><h3>Role details</h3><p v-for="fact in unit.mechanics" :key="fact">{{ fact }}</p></div></div></div>
          </article>
          <p v-if="!filteredUnits(group, queries[id]).length" class="empty">No matching units.</p>
        </div>
      </section>
    </template>
  </main>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import EnemyPortrait from './EnemyPortrait.vue';
import { enemyGuideGroups } from './enemy-guide-data.js';

const props = defineProps({ variant: { type: Number, required: true } });
const variant = props.variant;
const groups = enemyGuideGroups;
const groupIds = Object.keys(groups);
const activeId = ref(groupIds[0]);
const activeGroup = ref(groups[activeId.value]);
const query = ref('');
const queries = reactive(Object.fromEntries(groupIds.map((id) => [id, ''])));
const playerCount = ref(10);
const sprites = ref({});
const layoutNames = ['Compact reference table', 'Visual unit cards', 'All-factions field guide'];
const layoutDescriptions = [
  'One row per unit, with behavior, stats, and role details visible.',
  'Portrait-led cards with player-scaled counts and map spawn areas above the roster.',
  'Browse every faction on one page; expand only the units you need.',
];

const wholePlayers = computed(() => Math.max(0, Math.floor(Number(playerCount.value) || 0)));
const cap = (value, maximum) => Math.min(value, maximum);
const projections = {
  incursion: (players) => [
    { label: 'Wave Assault commander', value: `${4 + Math.floor(players / 2)} squads`, detail: '4 base; one more per 2 players.' },
    { label: 'Extraction commander', value: `${4 + Math.floor(players / 3)} squads`, detail: '4 base; one more per 3 players.' },
    { label: 'Pressure groups', value: `${2 + Math.floor(players / 10)} groups · ${4 + 2 * Math.floor(players / 10)} squads`, detail: '2 squads per group; new groups per 10 players.' },
    { label: 'Flamer squads', value: `${cap(1 + Math.floor(players / 20), 3)} assault · ${cap(1 + Math.floor(players / 15), 6)} extraction`, detail: 'Additional squads are capped by the mode.' },
    { label: 'Commando squads', value: `${cap(1 + Math.floor(players / 10), 8)}`, detail: 'Night-raid conditions apply.' },
  ],
  zombies: (players) => [
    { label: 'Assault population target', value: `${700 + 50 * players}`, detail: 'Starts at 200; target is 700 plus 50 per player.' },
    { label: 'Extraction population target', value: `${1000 + 100 * players}`, detail: '1,000 plus 100 per player.' },
    { label: 'Timed wave batches', value: `${Math.min(Math.max(300, 50 * players), Math.max(150, 20 * players), Math.max(150, 10 * players))}–${Math.max(Math.max(300, 50 * players), Math.max(150, 20 * players), Math.max(150, 10 * players))}`, detail: 'Range across the configured wave sizes; map and wave determine which batch.' },
    { label: 'Extraction groups', value: `${Math.min(16, 4 + Math.floor(players / 5)) * 20}–${Math.min(16, 4 + Math.floor(players / 5)) * 30} zombies`, detail: '20–30 per group; 4 base groups, one more per 5 players, capped at 16.' },
  ],
  anomalies: (players) => [
    { label: 'Assault populations', value: `Skitters ${150 + 30 * players} · venators ${25 + 5 * players} · archons ${8 + players} · behemoths ${8 + players}`, detail: 'Targets before Containment.' },
    { label: 'Containment populations', value: `Skitters ${200 + 30 * players} · venators ${30 + 5 * players} · archons ${8 + players} · behemoths ${8 + players}`, detail: 'Population targets for Containment.' },
    { label: 'Venator groups', value: `${Math.min(8, 3 + Math.floor(players / 5))} groups · ${Math.min(8, 3 + Math.floor(players / 5)) * 4}–${Math.min(8, 3 + Math.floor(players / 5)) * 8} venators`, detail: 'Containment; 4–8 per group, up to 8 groups.' },
  ],
  xenos: (players) => [
    { label: 'Preparation', value: `Drones ${30 + 5 * players} · facehuggers ${30 + 4 * players} · queen 1`, detail: 'Population targets.' },
    { label: 'Wave Assault', value: `Drones ${50 + 5 * players} · facehuggers ${40 + 5 * players} · queen 1`, detail: 'Population targets.' },
    { label: 'Night reinforcements', value: `Drones ${8 + players} · facehuggers ${4 + players}`, detail: 'The configured per-night scaling also applies.' },
    { label: 'Extraction lurkers', value: `${40 + 3 * players} facehuggers`, detail: 'Scattered around map-defined nest sites.' },
  ],
};
const projectedSpawns = computed(() => (projections[activeId.value] || (() => []))(wholePlayers.value));

function filteredUnits(group, search = query.value) {
  const parts = (search || '').toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  return group.units.filter((unit) => {
    const haystack = [unit.name, unit.variants, unit.roleKind, ...(unit.combinations || []), unit.note, ...unit.stats, ...unit.behaviors, ...unit.mechanics].join(' ').toLocaleLowerCase();
    return parts.every((part) => haystack.includes(part));
  });
}

function chooseGroup(id) {
  activeId.value = id;
  activeGroup.value = groups[id];
}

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
.enemy-options { max-width: 1360px; margin: 0 auto; color: var(--color-text-primary); }
.options-head { display: flex; align-items: end; justify-content: space-between; gap: 18px; margin-bottom: 16px; }
.options-head h1 { margin: 0 0 5px; font-size: clamp(1.8rem, 4vw, 2.5rem); }
.layout-description { margin: 0; color: var(--color-text-secondary); }
.eyebrow { margin: 0 0 5px; color: var(--color-positive-outline); font-size: .76rem; font-weight: 750; letter-spacing: .08em; text-transform: uppercase; }
.layout-switch, .group-switch { display: flex; flex-wrap: wrap; gap: 7px; margin-bottom: 14px; }
.layout-switch a, .group-switch button, .group-switch a { display: inline-flex; align-items: center; min-height: 38px; padding: 7px 11px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-control); background: var(--color-surface-panel); color: var(--color-text-primary); font: inherit; font-size: .86rem; text-decoration: none; cursor: pointer; }
.layout-switch [aria-current="page"], .group-switch [aria-pressed="true"] { border-color: var(--color-positive-outline); background: #203829; color: var(--color-text-primary); }
.group-intro { display: flex; justify-content: space-between; align-items: end; gap: 20px; margin: 4px 0 14px; }
.group-intro h2 { margin: 0 0 5px; font-size: 1.55rem; }
.group-intro > div > p:last-child, .briefing-heading > div > p:last-child { max-width: 780px; margin: 0; color: var(--color-text-secondary); line-height: 1.45; }
.find { display: grid; flex: 0 0 min(100%, 300px); gap: 4px; font-size: .78rem; font-weight: 650; }
.find input { width: 100%; height: 40px; padding: 0 10px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-control); background: var(--color-surface-panel); color: var(--color-text-primary); }
.group-notes, .briefing-notes { margin-bottom: 12px; padding: 10px 12px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-card); background: var(--color-surface-panel); }
.group-notes h2 { margin: 0; color: var(--color-positive-outline); font-size: .9rem; }
.briefing-notes > strong { color: var(--color-positive-outline); font-size: .82rem; }
.note-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; padding-top: 10px; }
.note-grid p, .briefing-notes p { margin: 0; color: var(--color-text-secondary); font-size: .84rem; line-height: 1.4; }
.note-grid strong, .briefing-notes strong { color: var(--color-text-primary); }
.spawn-table { margin-bottom: 14px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-card); overflow: hidden; }
.spawn-table h2 { margin: 0; padding: 9px 12px; background: #1a281e; font-size: .92rem; }
.spawn-row { display: grid; grid-template-columns: minmax(155px, .28fr) 1fr; gap: 14px; padding: 9px 12px; border-top: 1px solid var(--color-border-divider); font-size: .84rem; line-height: 1.4; }
.spawn-row strong { color: var(--color-positive-outline); }
.spawn-row span { color: var(--color-text-secondary); }
.table-wrap { overflow: auto; border: 1px solid var(--color-border-divider); border-radius: var(--radius-card); }
table { width: 100%; border-collapse: collapse; min-width: 840px; background: var(--color-surface-panel); }
th, td { padding: 10px; border-bottom: 1px solid var(--color-border-divider); text-align: left; vertical-align: top; }
th { position: sticky; top: 0; z-index: 1; background: #1a281e; color: var(--color-positive-outline); font-size: .76rem; letter-spacing: .04em; text-transform: uppercase; }
td:first-child { width: 24%; } td:nth-child(2) { width: 31%; }
.unit-cell { display: flex; align-items: center; gap: 9px; }
.unit-cell :deep(.enemy-portrait) { width: 54px; height: 54px; border: 1px solid var(--color-border-divider); border-radius: 8px; background: #101711; }
.unit-cell :deep(.enemy-portrait img), .unit-cell :deep(.enemy-portrait canvas) { width: 50px; height: 50px; }
.unit-cell div { display: grid; gap: 2px; }
.unit-cell small, .gallery-card small, .briefing-unit small { color: var(--color-text-secondary); font-size: .72rem; line-height: 1.3; }
.unit-cell strong { font-size: .95rem; }
.unit-cell span { color: var(--color-positive-outline); font-size: .72rem; }
.stat-list { display: flex; flex-wrap: wrap; gap: 5px; margin: 0; padding: 0; list-style: none; }
.stat-list li { padding: 4px 7px; border: 1px solid var(--color-border-divider); border-radius: 999px; color: var(--color-text-primary); font-size: .76rem; line-height: 1.3; }
.unit-note { margin: 8px 0 0; padding: 8px; border-left: 2px solid var(--color-positive-outline); background: #1b281f; font-size: .8rem; line-height: 1.4; }
.detail-pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; padding-top: 9px; }
.detail-pair h3, .detail-pair h4 { margin: 0 0 5px; color: var(--color-positive-outline); font-size: .75rem; text-transform: uppercase; }
.detail-pair p { margin: 0 0 6px; color: var(--color-text-secondary); font-size: .8rem; line-height: 1.4; }
.empty { padding: 12px; color: var(--color-text-secondary); }

/* Option 2: visual cards make portraits and key numbers the first scan targets. */
.overview-strip { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-bottom: 12px; }
.overview-strip article, .spawn-board article { padding: 10px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-card); background: var(--color-surface-panel); }
.overview-strip strong { font-size: .82rem; }
.overview-strip p, .spawn-board p { margin: 4px 0 0; color: var(--color-text-secondary); font-size: .78rem; line-height: 1.4; }
.spawn-board { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-bottom: 14px; }
.spawn-board > header { grid-column: 1 / -1; display: flex; justify-content: space-between; align-items: baseline; }
.spawn-board > header .eyebrow { margin: 0; }
.spawn-board > header > span { color: var(--color-text-secondary); font-size: .76rem; }
.spawn-board h3 { margin: 0; color: var(--color-positive-outline); font-size: .82rem; }
.spawn-locations { margin: -4px 0 14px; padding: 10px 12px; border-left: 3px solid var(--color-positive-outline); background: #18231c; color: var(--color-text-secondary); font-size: .84rem; line-height: 1.45; }
.spawn-locations strong { color: var(--color-text-primary); }
.spawn-counts { margin-bottom: 16px; padding: 12px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-card); background: var(--color-surface-panel); }
.spawn-counts-heading { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 10px; }
.spawn-counts-heading h3 { margin: 0; font-size: .95rem; }
.spawn-counts-heading p { margin: 3px 0 0; color: var(--color-text-secondary); font-size: .8rem; }
.spawn-counts-heading label { display: flex; align-items: center; gap: 8px; font-size: .82rem; font-weight: 650; }
.spawn-counts-heading input { width: 88px; min-height: 38px; padding: 6px 8px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-control); background: var(--color-surface-panel); color: var(--color-text-primary); font: inherit; }
.spawn-count-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.spawn-count-grid article { display: grid; gap: 4px; padding: 10px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-card); }
.spawn-count-grid strong { font-size: .78rem; }
.spawn-count-grid span { color: var(--color-positive-outline); font-size: .95rem; font-weight: 750; }
.spawn-count-grid small { color: var(--color-text-secondary); font-size: .73rem; line-height: 1.35; }
.unit-gallery { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.gallery-card { min-width: 0; padding: 13px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-card); background: var(--color-surface-panel); }
.gallery-card > header { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
.gallery-card > header :deep(.enemy-portrait) { width: 104px; height: 104px; border: 1px solid var(--color-border-divider); border-radius: 10px; background: #101711; }
.gallery-card > header :deep(.enemy-portrait img), .gallery-card > header :deep(.enemy-portrait canvas) { width: 96px; height: 96px; }
.gallery-card h3 { margin: 2px 0 0; font-size: 1.1rem; }
.role-tags { display: flex; flex-wrap: wrap; gap: 4px; margin: 5px 0 0; }
.role-tags span { padding: 3px 6px; border: 1px solid var(--color-border-divider); border-radius: 999px; color: var(--color-positive-outline); font-size: .68rem; }
.gallery-card > .stat-list { margin-bottom: 9px; }
.gallery-card .always-visible { padding-top: 8px; border-top: 1px solid var(--color-border-divider); }
.gallery-card .detail-pair { grid-template-columns: minmax(0, 1fr); gap: 7px; }

/* Option 3: one page, short section headers, and expandable unit entries. */
.briefing-group { scroll-margin-top: 20px; margin-bottom: 26px; padding-bottom: 18px; border-bottom: 1px solid var(--color-border-divider); }
.briefing-heading { display: flex; justify-content: space-between; align-items: end; gap: 16px; margin-bottom: 10px; }
.briefing-heading h2 { margin: 0 0 4px; font-size: 1.55rem; }
.briefing-spawn { display: grid; grid-template-columns: 100px repeat(3, minmax(0, 1fr)); gap: 7px; align-items: start; margin-bottom: 8px; padding: 9px; border-left: 3px solid var(--color-positive-outline); background: #18231c; }
.briefing-spawn > strong { color: var(--color-positive-outline); font-size: .82rem; }
.briefing-spawn > span { color: var(--color-text-secondary); font-size: .76rem; line-height: 1.35; }
.briefing-spawn b { color: var(--color-text-primary); }
.briefing-notes { padding: 8px 10px; }
.briefing-notes > div { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; padding-top: 8px; }
.briefing-roster { display: grid; gap: 5px; }
.briefing-unit { overflow: hidden; border: 1px solid var(--color-border-divider); border-radius: var(--radius-control); background: var(--color-surface-panel); }
.briefing-unit > header { display: grid; grid-template-columns: 52px minmax(150px, .6fr) minmax(0, 1.4fr); align-items: center; gap: 9px; padding: 6px 9px; }
.briefing-unit header :deep(.enemy-portrait) { width: 48px; height: 48px; border: 1px solid var(--color-border-divider); border-radius: 7px; background: #101711; }
.briefing-unit header :deep(.enemy-portrait img), .briefing-unit header :deep(.enemy-portrait canvas) { width: 44px; height: 44px; }
.briefing-name { display: grid; gap: 2px; }
.briefing-name strong { font-size: .88rem; }
.briefing-name > span:not(:first-child) { color: var(--color-positive-outline); font-size: .7rem; }
.summary-stats { color: var(--color-text-secondary); font-size: .74rem; line-height: 1.35; }
.briefing-detail { padding: 5px 14px 12px 70px; border-top: 1px solid var(--color-border-divider); }
.briefing-detail .detail-pair { padding-top: 8px; }
.briefing-detail .role-tags { margin: 7px 0 0; }
.anchor-switch { position: sticky; top: 0; z-index: 3; padding: 6px 0; background: var(--color-app-background); }
@media (max-width: 850px) { .spawn-board, .overview-strip, .note-grid, .briefing-notes > div, .spawn-count-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .briefing-spawn { grid-template-columns: 85px repeat(2, minmax(0, 1fr)); } .briefing-spawn > span:last-child { grid-column: 2 / -1; } }
@media (max-width: 620px) { .options-head, .group-intro, .briefing-heading { align-items: stretch; flex-direction: column; } .layout-switch { margin-top: 4px; } .find { flex-basis: auto; width: 100%; } .overview-strip, .spawn-board, .note-grid, .briefing-notes > div, .spawn-count-grid { grid-template-columns: minmax(0, 1fr); } .spawn-counts-heading { align-items: flex-start; } .briefing-spawn { grid-template-columns: 1fr; } .briefing-spawn > span:last-child { grid-column: auto; } .unit-gallery { grid-template-columns: minmax(0, 1fr); } .detail-pair { grid-template-columns: minmax(0, 1fr); } .briefing-unit > header { grid-template-columns: 46px minmax(0, 1fr); } .briefing-unit header :deep(.enemy-portrait) { width: 42px; height: 42px; } .briefing-unit header :deep(.enemy-portrait img), .briefing-unit header :deep(.enemy-portrait canvas) { width: 40px; height: 40px; } .summary-stats { grid-column: 2; } .briefing-detail { padding-left: 14px; } }
</style>
