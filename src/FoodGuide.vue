<template>
  <main class="food-guide">
    <header class="food-heading">
      <div>
        <p class="eyebrow">Chemistry</p>
        <h1>Food</h1>
        <p>Chef recipes, meal effects, and other edible foods and drinks. Search names, ingredients, effects, cooking methods, or unlock ranks.</p>
      </div>
      <q-btn flat no-caps icon="menu_book" href="/chemistry/recipes" label="Chemistry Recipes" />
    </header>

    <div class="food-controls">
      <q-input v-model="query" outlined dense dark clearable debounce="120" placeholder="Search food, ingredients, effects…" aria-label="Search foods">
        <template #prepend><q-icon name="search" /></template>
      </q-input>
      <div class="food-filters" role="group" aria-label="Filter foods">
        <q-btn v-for="option in filters" :key="option.value" dense no-caps :outline="filter !== option.value"
          :unelevated="filter === option.value" :color="filter === option.value ? 'positive' : 'grey-7'"
          :label="`${option.label} ${counts[option.value]}`" @click="setFilter(option.value)" />
      </div>
      <q-select v-if="filter === 'craftable'" v-model="rankFilter" outlined dense dark emit-value map-options :options="rankOptions"
        label="Chef rank" aria-label="Filter by chef rank" clearable class="rank-filter" />
    </div>

    <p v-if="loading" class="food-state"><q-spinner-dots size="24px" /> Loading food definitions…</p>
    <q-banner v-else-if="error" rounded class="food-error">{{ error }}</q-banner>
    <template v-else>
      <p class="food-count">{{ visibleFoods.length }} of {{ foods.length }} entries</p>
      <div v-if="visibleFoods.length" class="food-grid">
        <article v-for="food in visibleFoods" :key="food.id" class="food-card">
          <div class="food-card-heading">
            <div class="food-title"><MedicalItemSprite :sprite="food.sprite" :atlas-scale="atlasScale" icon="restaurant" /><div><h2>{{ food.name }}</h2><span class="food-kind">{{ food.kind }}</span></div></div>
            <q-badge :color="food.craftable ? 'positive' : 'grey-8'" :text-color="food.craftable ? 'black' : 'white'"
              :label="food.craftable ? 'Chef recipe' : 'Not a chef recipe'" />
          </div>

          <section v-if="food.benefits.length" class="food-section">
            <h3>Benefits</h3>
            <ul><li v-for="effect in food.benefits" :key="effect">{{ effect }}</li></ul>
            <p v-if="food.duration" class="food-duration">Meal effect duration: {{ food.duration }} minutes</p>
          </section>
          <section v-if="food.downsides.length" class="food-section">
            <h3>Downsides</h3>
            <ul><li v-for="effect in food.downsides" :key="effect">{{ effect }}</li></ul>
          </section>
          <section v-if="!food.benefits.length && !food.downsides.length" class="food-section">
            <h3>Effects</h3><p>No listed effects.</p>
          </section>

          <section v-for="(recipe, recipeIndex) in food.recipes" :key="recipe.id" class="food-section">
            <h3>Chef recipe<template v-if="food.recipes.length > 1"> · option {{ recipeIndex + 1 }}</template></h3>
            <p v-if="recipe.ingredients.length">{{ recipe.ingredients.join(' · ') }}</p>
            <p v-else>No ingredients listed.</p>
            <p class="food-method">{{ recipe.method }}<template v-if="recipe.unlock"> · {{ recipe.unlock }}</template></p>
            <p class="food-rank">Chef rank: {{ recipe.rank }}</p>
          </section>
          <section v-if="food.contents.length" class="food-section food-contents">
            <h3>Contents</h3><p>{{ food.contents.join(' · ') }}</p>
          </section>
        </article>
      </div>
      <div v-else class="food-empty">No foods match “{{ query }}”. Try a broader name, ingredient, or effect.</div>
    </template>
  </main>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import MedicalItemSprite from './MedicalItemSprite.vue';

const foods = ref([]);
const query = ref('');
const filter = ref('all');
const rankFilter = ref('');
const atlasScale = ref(2);
const loading = ref(true);
const error = ref('');
const filters = [
  { value: 'all', label: 'All' },
  { value: 'craftable', label: 'Chef' },
  { value: 'other', label: 'Other' },
  { value: 'benefits', label: 'Beneficial' },
  { value: 'downsides', label: 'Detrimental' },
  { value: 'no-effects', label: 'None' },
];
const setFilter = (value) => {
  filter.value = value;
  if (value !== 'craftable') rankFilter.value = '';
};
const counts = computed(() => ({
  all: foods.value.length,
  craftable: foods.value.filter(({ craftable }) => craftable).length,
  other: foods.value.filter(({ craftable }) => !craftable).length,
  benefits: foods.value.filter(({ benefits }) => benefits.length).length,
  downsides: foods.value.filter(({ downsides }) => downsides.length).length,
  'no-effects': foods.value.filter(({ benefits, downsides }) => !benefits.length && !downsides.length).length,
}));
const visibleFoods = computed(() => {
  const needle = query.value.trim().toLocaleLowerCase();
  return foods.value.filter((food) => {
    const matchesFilter = filter.value === 'all'
      || (filter.value === 'craftable' && food.craftable)
      || (filter.value === 'other' && !food.craftable)
      || (filter.value === 'benefits' && food.benefits.length)
      || (filter.value === 'downsides' && food.downsides.length)
      || (filter.value === 'no-effects' && !food.benefits.length && !food.downsides.length);
    const matchesRank = !rankFilter.value || food.recipes.some(({ rank }) => rank === rankFilter.value);
    return matchesFilter && matchesRank && (!needle || food.searchText.toLocaleLowerCase().includes(needle));
  });
});
const rankOptions = computed(() => [
  ...[...new Set(foods.value.flatMap(({ recipes }) => recipes.map(({ rank }) => rank)).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b)).map((rank) => ({ label: rank, value: rank })),
]);

onMounted(async () => {
  try {
    const response = await fetch('/api/food-guide.json');
    if (!response.ok) throw new Error('Food data is unavailable. Start the local API or rebuild the static site data.');
    const data = await response.json();
    foods.value = data.foods;
    atlasScale.value = data.atlasScale || 2;
  } catch (cause) {
    error.value = cause.message || 'Could not load food data.';
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped>
.food-guide { max-width: 1120px; margin: 0 auto; }
.food-heading { display:flex; justify-content:space-between; align-items:flex-start; gap:20px; margin-bottom:22px; }
.food-heading h1 { margin:0 0 8px; font-size:clamp(2rem,5vw,3rem); }
.food-heading p:not(.eyebrow) { max-width:760px; margin:0; color:var(--color-text-secondary); }
.eyebrow { margin:0 0 6px; color:var(--color-positive-outline); font-size:.8rem; letter-spacing:.08em; text-transform:uppercase; }
.food-controls { display:grid; grid-template-columns:minmax(220px,1fr) auto; align-items:center; gap:12px; margin-bottom:12px; }
.rank-filter { grid-column:1 / -1; max-width:300px; }
.food-filters { display:flex; flex-wrap:wrap; gap:6px; }
.food-count { margin:0 0 10px; color:var(--color-text-secondary); font-size:.88rem; }
.food-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
.food-card { min-width:0; padding:16px; border:1px solid var(--color-border-divider); border-radius:var(--radius-card); background:var(--color-surface-panel); }
.food-card-heading { display:flex; justify-content:space-between; align-items:flex-start; gap:12px; }
.food-card-heading h2 { margin:0 0 3px; font-size:1.12rem; }
.food-title { display:flex; align-items:center; gap:10px; min-width:0; }
.food-kind { color:var(--color-text-secondary); font-size:.78rem; }
.food-section { margin-top:13px; }
.food-section h3 { margin:0 0 5px; color:var(--color-positive-outline); font-size:.84rem; }
.food-section p, .food-section ul { margin:0; color:var(--color-text-primary); font-size:.9rem; line-height:1.5; }
.food-section ul { padding-left:19px; }
.food-method, .food-duration { margin-top:5px !important; color:var(--color-text-secondary) !important; font-size:.82rem !important; }
.food-rank { margin-top:3px !important; color:var(--color-text-secondary) !important; font-size:.82rem !important; }
.food-state { display:flex; align-items:center; gap:8px; color:var(--color-text-secondary); }
.food-error, .food-empty { padding:16px; border:1px solid var(--color-border-divider); border-radius:var(--radius-card); background:var(--color-surface-panel); color:var(--color-text-secondary); }
@media(max-width:760px) { .food-heading { flex-direction:column; } .food-controls { grid-template-columns:1fr; } .food-grid { grid-template-columns:1fr; } }
</style>
