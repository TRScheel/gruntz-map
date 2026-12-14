<template>
  <main class="enemy-guide">
    <header class="enemy-hero">
      <p class="eyebrow">Enemies</p>
      <h1>{{ group.title }}</h1>
      <p>{{ group.intro }}</p>
    </header>

    <nav class="enemy-groups" aria-label="Enemy guide pages">
      <a v-for="item in groupLinks" :key="item.id" :href="`/enemies/${item.id}`" :aria-current="item.id === groupId ? 'page' : undefined">
        {{ item.label }}
      </a>
    </nav>

    <section class="enemy-overview" aria-label="Group overview">
      <article v-for="(item, index) in group.overview" :key="item[0]">
        <span>{{ String(index + 1).padStart(2, '0') }}</span>
        <div><h2>{{ item[0] }}</h2><p>{{ item[1] }}</p></div>
      </article>
    </section>

    <section class="enemy-spawning" aria-labelledby="spawning-title">
      <div class="spawning-heading"><p class="eyebrow">How enemies arrive</p><h2 id="spawning-title">Spawn mechanics</h2></div>
      <div class="spawning-grid">
        <article v-for="(item, index) in group.spawning" :key="item[0]">
          <span>{{ String(index + 1).padStart(2, '0') }}</span>
          <div><h3>{{ item[0] }}</h3><p>{{ item[1] }}</p></div>
        </article>
      </div>
      <p class="spawn-locations"><strong>Where they spawn:</strong> {{ group.spawnLocations }}</p>
    </section>

    <section class="enemy-roster" aria-labelledby="roster-title">
      <div class="roster-heading">
        <div><h2 id="roster-title">Unit roster</h2><p>{{ visibleUnits.length }} of {{ group.units.length }} entries</p></div>
        <label><span>Find a unit or mechanic</span><input v-model.trim="search" type="search" placeholder="Search stats, behavior, mechanics" /></label>
      </div>

      <div class="enemy-cards">
        <article v-for="unit in visibleUnits" :key="unit.id" class="enemy-card">
          <header class="enemy-card-header">
            <EnemyPortrait :sprite="sprites[unit.id]" />
            <div class="unit-heading"><p class="unit-type">{{ unit.variants }}</p><h3>{{ unit.name }}</h3><div v-if="unit.roleKind || unit.combinations?.length" class="unit-role"><span v-if="unit.roleKind">{{ unit.roleKind }}</span><span v-if="unit.combinations?.length">Can combine as {{ unit.combinations.join(' · ') }}</span></div></div>
          </header>
          <section><h4>Stats</h4><ul class="stat-chips"><li v-for="stat in unit.stats" :key="stat">{{ stat }}</li></ul></section>
          <aside v-if="unit.note" class="unit-callout">{{ unit.note }}</aside>
          <div class="enemy-detail-columns">
            <section><h4>Behavior</h4><ul><li v-for="fact in unit.behaviors" :key="fact">{{ fact }}</li></ul></section>
            <section><h4>Role details</h4><ul><li v-for="fact in unit.mechanics" :key="fact">{{ fact }}</li></ul></section>
          </div>
        </article>
        <p v-if="!visibleUnits.length" class="empty-state">No units match this search.</p>
      </div>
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
const search = ref('');
const sprites = ref({});
const visibleUnits = computed(() => {
  const query = search.value.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  return group.value.units.filter((unit) => {
    const haystack = [unit.name, unit.variants, unit.roleKind, ...(unit.combinations || []), unit.note, ...unit.stats, ...unit.behaviors, ...unit.mechanics].join(' ').toLocaleLowerCase();
    return query.every((part) => haystack.includes(part));
  });
});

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
.enemy-guide { max-width: 1240px; margin: 0 auto; color: var(--color-text-primary); }
.enemy-hero { margin: 0 0 18px; }
.enemy-hero h1 { margin: 0 0 8px; font-size: clamp(2rem, 5vw, 3rem); }
.enemy-hero > p:last-child { max-width: 850px; margin: 0; color: var(--color-text-secondary); line-height: 1.5; }
.eyebrow { margin: 0 0 5px; color: var(--color-positive-outline); font-size: .78rem; font-weight: 750; letter-spacing: .09em; text-transform: uppercase; }
.enemy-groups { display: flex; gap: 7px; overflow-x: auto; margin-bottom: 14px; }
.enemy-groups a { flex: 0 0 auto; padding: 7px 10px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-control); color: var(--color-text-primary); text-decoration: none; }
.enemy-groups a[aria-current="page"] { border-color: var(--color-positive-outline); background: #203829; }
.enemy-overview { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-bottom: 24px; }
.enemy-overview article { display: flex; gap: 10px; padding: 13px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-card); background: var(--color-surface-panel); }
.enemy-overview article > span { color: var(--color-positive-outline); font-weight: 800; font-variant-numeric: tabular-nums; }
.enemy-overview h2 { margin: 0 0 5px; font-size: .98rem; }
.enemy-overview p { margin: 0; color: var(--color-text-secondary); font-size: .86rem; line-height: 1.45; }
.enemy-spawning { margin: 0 0 24px; }
.spawn-locations { margin: 10px 0 0; padding: 10px 12px; border-left: 3px solid var(--color-positive-outline); background: #18231c; color: var(--color-text-secondary); line-height: 1.45; }
.spawn-locations strong { color: var(--color-text-primary); }
.spawning-heading { margin: 0 0 10px; }
.spawning-heading .eyebrow { margin-bottom: 3px; }
.spawning-heading h2 { margin: 0; font-size: 1.45rem; }
.spawning-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.spawning-grid article { display: flex; gap: 10px; padding: 13px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-card); background: var(--color-surface-panel); }
.spawning-grid article > span { color: var(--color-positive-outline); font-weight: 800; font-variant-numeric: tabular-nums; }
.spawning-grid h3 { margin: 0 0 5px; font-size: .98rem; }
.spawning-grid p { margin: 0; color: var(--color-text-secondary); font-size: .86rem; line-height: 1.45; }
.enemy-roster { margin-top: 10px; }
.roster-heading { display: flex; justify-content: space-between; align-items: end; gap: 14px; margin-bottom: 12px; }
.roster-heading h2 { margin: 0; font-size: 1.45rem; }
.roster-heading p { margin: 3px 0 0; color: var(--color-text-secondary); font-size: .83rem; }
.roster-heading label { display: grid; gap: 5px; width: min(100%, 360px); font-size: .82rem; font-weight: 650; }
.roster-heading input { width: 100%; min-width: 0; height: 40px; padding: 0 10px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-control); background: var(--color-surface-panel); color: var(--color-text-primary); }
.enemy-cards { display: grid; gap: 12px; }
.enemy-card { padding: 15px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-card); background: var(--color-surface-panel); }
.enemy-card-header { display: flex; align-items: center; gap: 14px; min-height: 90px; margin-bottom: 12px; }
.enemy-card-header :deep(.enemy-portrait) { min-width: 88px; min-height: 88px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-control); background: #101711; }
.enemy-card-header h3 { margin: 0; font-size: 1.25rem; }
.unit-heading { min-width: 0; }
.unit-type { margin: 0 0 3px; color: var(--color-text-secondary); font-size: .78rem; }
.unit-role { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 7px; }
.unit-role span { padding: 4px 7px; border: 1px solid var(--color-border-divider); border-radius: 999px; color: var(--color-positive-outline); font-size: .75rem; }
.enemy-card h4 { margin: 0 0 7px; color: var(--color-positive-outline); font-size: .77rem; letter-spacing: .06em; text-transform: uppercase; }
.stat-chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 14px; padding: 0; list-style: none; }
.stat-chips li { padding: 5px 8px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-control); color: var(--color-text-primary); font-size: .8rem; font-variant-numeric: tabular-nums; }
.enemy-detail-columns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; }
.enemy-detail-columns ul { display: grid; gap: 6px; margin: 0; padding-left: 18px; color: var(--color-text-secondary); font-size: .88rem; line-height: 1.45; }
.unit-callout { margin: 0 0 14px; padding: 11px 12px; border-left: 3px solid var(--color-positive-outline); background: #1b281f; color: var(--color-text-primary); font-size: .88rem; line-height: 1.5; }
.empty-state { margin: 0; padding: 14px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-control); color: var(--color-text-secondary); }
@media (max-width: 760px) { .enemy-overview, .spawning-grid { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 600px) { .roster-heading { align-items: stretch; flex-direction: column; } .roster-heading label { width: 100%; } .enemy-detail-columns { grid-template-columns: minmax(0, 1fr); } }
</style>
