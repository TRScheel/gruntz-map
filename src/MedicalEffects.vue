<template>
  <section class="medical-effects" aria-labelledby="effects-title">
    <header>
      <div>
        <h2 id="effects-title">Effects <small v-if="total">{{ total }}</small></h2>
        <p>Reagent effects defined in {{ gameVersion ? `Gruntz ${gameVersion}` : 'the game build used by the mapper' }}.</p>
      </div>
      <label>
        Filter effects or reagents
        <input v-model.trim="query" type="search" placeholder="Bleeding, Coagulex, oxygen" />
      </label>
    </header>
    <p v-if="loading" role="status">Loading effects…</p>
    <p v-else-if="!total" role="status">Effect data is unavailable for this build.</p>
    <template v-else>
      <div class="effect-filters" role="group" aria-label="Filter by category">
        <button type="button" :aria-pressed="!category" @click="category = ''">All {{ total }}</button>
        <button v-for="group in groups" :key="group.name" type="button"
          :aria-pressed="category === group.name" @click="category = group.name">
          {{ group.name }} {{ group.effects.length }}
        </button>
      </div>
      <section v-for="group in visibleGroups" :key="group.name" class="effect-group">
        <h3>{{ group.name }} <small>{{ group.effects.length }}</small></h3>
        <ul>
          <li v-for="effect in group.effects" :key="effect.id">
            <details>
              <summary>{{ effect.label }}</summary>
              <p v-if="effectNotes[effect.id]">{{ effectNotes[effect.id] }}</p>
              <p>{{ effect.reagents.join(', ') }}</p>
            </details>
          </li>
        </ul>
      </section>
      <p v-if="!visibleGroups.length" role="status">No matching effects.</p>
    </template>
  </section>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';

const categories = {
  General: {
    Fueling: 'Burns as fuel', Oxidizing: 'Feeds a fire', Intravenous: 'Injection only',
    Sedative: 'Knocks out above a dose', Cryometabolizing: 'Metabolizes in a cryo cell',
    Thermostabilizing: 'Steadies body temperature',
  },
  Medicated: {
    Antiradiation: 'Blunts radiation', Antihallucinogenic: 'Clears hallucinations', Antitoxic: 'Treats toxin damage',
    Veinmending: 'Heals internal bleeding over time', Cardiostabilizing: 'Prevents oxygen damage from severe pain',
    Bonemending: 'Knits fractures faster with a splint', Organstabilize: 'Suppresses organ damage symptoms',
    Neogenetic: 'Heals brute damage', Anticorrosive: 'Heals burn damage', Neuropeutic: 'Mends the brain',
    Oculopeutic: 'Mends the eyes', Oxygenating: 'Treats oxygen damage', Focusing: 'Reduces intoxication',
    Hemostatic: 'Stops external bleeding',
  },
  Painkillers: { Narcotic: 'Clouds the mind', Dissociative: 'Reduces suppression', Painkilling: 'Reduces pain' },
  Poisoned: { Corrosive: 'Causes internal burns', Toxic: 'Causes toxin damage', Hypoxemic: 'Causes oxygen damage' },
  Fed: { Nutritious: 'Feeds', Hydrating: 'Hydrates' },
  Stimulated: { Stimulant: 'Stimulates' },
  Intoxicant: { Alcoholic: 'Intoxicates and dulls pain' },
};
const effectNotes = {
  Cardiostabilizing: 'Suppresses the extra oxygen damage from Severe and Horrible pain. It also contributes to pain reduction. The game uses the strongest pain reduction present.',
  Oxygenating: 'Blocks oxygen damage from critical condition itself. Dexalin Plus clears existing oxygen damage in one metabolism cycle. Dexalin reduces it in steps.',
  Organstabilize: 'Temporarily suppresses organ complications, including oxygen penalties from lung or heart injury. Check the HF2 organ readout separately.',
  Dissociative: 'Reduces incoming suppression. Ketamine cuts the amount by 80% and Oxycodone by 40% when used alone.',
  Sedative: 'Soporific puts you to sleep at 2.5 U in the bloodstream and also causes narcotic impairment. Ketamine has a separate knockout check that starts at 10 U. These are different reagents with different thresholds.',
  Focusing: 'Clears alcoholic reagents and reduces intoxication.',
};
const known = new Set(Object.values(categories).flatMap(Object.keys));
const effects = ref({});
const gameVersion = ref('');
const loading = ref(true);
const category = ref('');
const query = ref('');

onMounted(async () => {
  try {
    const response = await fetch('/api/medical-inventory.json');
    if (response.ok) {
      const data = await response.json();
      effects.value = data.reagentEffects || {};
      gameVersion.value = data.gameVersion || '';
    }
  } catch {
    effects.value = {};
  } finally {
    loading.value = false;
  }
});

const total = computed(() => Object.keys(effects.value).length);
const groups = computed(() => {
  const other = Object.fromEntries(Object.keys(effects.value).filter((id) => !known.has(id)).map((id) => [id, id]));
  return Object.entries({ ...categories, Other: other }).map(([name, labels]) => ({
    name,
    effects: Object.entries(labels).filter(([id]) => effects.value[id]?.length)
      .map(([id, label]) => ({ id, label, reagents: effects.value[id] })),
  })).filter((group) => group.effects.length);
});
const visibleGroups = computed(() => {
  const search = query.value.toLowerCase();
  return groups.value.filter(({ name }) => !category.value || name === category.value)
    .map(({ name, effects: entries }) => ({
      name,
      effects: entries.filter(({ label, id, reagents }) =>
        [label, id, effectNotes[id] || '', ...reagents].some((value) => value.toLowerCase().includes(search))),
    })).filter((group) => group.effects.length);
});
</script>

<style scoped>
.medical-effects { display:grid; gap:var(--space-4); }
.medical-effects header { display:flex; align-items:end; justify-content:space-between; flex-wrap:wrap; gap:var(--space-3); }
.medical-effects :is(h2,h3,p) { margin:0; }
.medical-effects h2 { font-size:1.5rem; line-height:1.35; }
.medical-effects small,.medical-effects p { color:var(--color-text-soft); }
.medical-effects small { margin-inline-start:.35em; font-weight:400; }
.medical-effects label { display:grid; gap:4px; }
.medical-effects :is(input,button) {
  color:var(--color-text-primary); background:var(--color-surface-control);
  border:1px solid var(--color-border-control); border-radius:var(--radius-control); padding:6px 9px; font:inherit;
}
.medical-effects :focus-visible { outline:2px solid var(--color-positive-outline); outline-offset:2px; }
.effect-filters { display:flex; flex-wrap:wrap; gap:6px; }
.effect-filters button,.effect-group summary { cursor:pointer; }
.effect-filters button[aria-pressed='true'] { color:var(--color-positive-outline); border-color:currentColor; }
.effect-group h3 {
  font-size:.8rem; line-height:1.4; text-transform:uppercase; letter-spacing:.07em;
  color:var(--color-text-soft); border-bottom:1px solid var(--color-border-subtle); padding-bottom:6px;
}
.effect-group ul {
  display:grid; grid-template-columns:repeat(auto-fill,minmax(min(100%,190px),1fr));
  align-items:start; gap:6px 16px; list-style:none; margin:8px 0 0; padding:0;
}
.effect-group summary { padding:6px 0; }
.effect-group details p { padding:0 0 6px 1.15em; font-size:.85rem; overflow-wrap:anywhere; }
</style>
