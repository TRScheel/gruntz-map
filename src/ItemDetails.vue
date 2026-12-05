<template>
  <main class="item-details">
    <a :href="backPage.href" class="catalog-link" @click="goBack">
      <q-icon name="arrow_back" aria-hidden="true" />
      <span>Back to {{ backLabel }}</span>
    </a>
    <p v-if="loading" role="status">Loading item…</p>
    <template v-else-if="item">
      <header class="item-heading">
        <h1>{{ item.name }}</h1>
        <code>{{ activeVariant.id }}</code>
      </header>
      <section v-if="item.relatedEntries?.length" class="related-entries">
        <h2>Related entries</h2>
        <ul>
          <li v-for="{ slug, id } in item.relatedEntries" :key="slug">
            <a :href="`/item/${slug}`"><code>{{ id }}</code></a>
          </li>
        </ul>
      </section>
      <dl class="item-summary">
        <div><dt>Category</dt><dd>{{ item.categories.join(' › ') }}</dd></div>
        <div v-if="item.aliases?.length"><dt>Also known as</dt><dd>{{ item.aliases.join(', ') }}</dd></div>
        <div>
          <dt>Fixed map placements</dt>
          <dd v-if="availableMaps.length">
            <ul class="item-map-placements">
              <li v-for="{ id, name, count } in availableMaps" :key="id">
                <a :href="mapSearchHref(id)">{{ name }}</a>
                <strong>{{ item.denominations ? '$' : '' }}{{ count.toLocaleString() }}</strong>
              </li>
            </ul>
          </dd>
          <dd v-else>None recorded</dd>
        </div>
      </dl>
      <section class="game-definition">
        <h2>Game definition</h2>
        <label v-if="item.variants?.length" class="item-variant-picker">
          Variant
          <select v-model="variantSlug" @change="updateVariantUrl">
            <option v-for="variant in item.variants" :key="variant.slug" :value="variant.slug">{{ variantLabel(variant) }}</option>
          </select>
        </label>
        <ItemDefinition v-if="definition" :key="activeVariant.slug" :definition="definition" />
        <div v-else-if="item.denominations" class="inherited-definitions">
          <details v-for="{ id, value } in item.denominations" :key="id">
            <summary>${{ value.toLocaleString() }} <code>{{ id }}</code></summary>
            <ItemDefinition :definition="bucket.definitions[id]" />
          </details>
        </div>
        <p v-else>No entity declaration was found for this item.</p>
      </section>
      <section v-if="parents.length" class="inherited-definitions">
        <h2>Parent definitions</h2>
        <details v-for="parent in parents" :key="parent.id">
          <summary><code>{{ parent.id }}</code></summary>
          <ItemDefinition :definition="parent" />
        </details>
      </section>
    </template>
    <template v-else>
      <h1>{{ loadError ? 'Item could not load' : 'Item not found' }}</h1>
      <p v-if="loadError" role="alert">Refresh the page to try again.</p>
      <p v-else>This item is unavailable in the current game catalog.</p>
    </template>
  </main>
</template>

<script setup>
import { computed, onMounted, ref, shallowRef } from 'vue';
import ItemDefinition from './ItemDefinition.vue';
import { itemDefinitionBucket } from './item-definition-bucket.js';

const props = defineProps({ slug: { type: String, required: true } });
const bucket = shallowRef(null);
const itemSlug = ref(props.slug);
const variantSlug = ref('');
const loading = ref(true);
const loadError = ref(false);
const item = computed(() => bucket.value && Object.hasOwn(bucket.value.items, itemSlug.value)
  ? bucket.value.items[itemSlug.value] : null);
const activeVariant = computed(() => item.value?.variants?.find(({ slug }) => slug === variantSlug.value) || item.value);
const pageLabels = {
  '/': 'Home', '/items': 'Items', '/equipment': 'Equipment', '/weapons': 'Weapons',
  '/loadout': 'Loadout Builder', '/map': 'Map Viewer',
};
const backPage = getBackPage();
const backLabel = computed(() => {
  if (!backPage.slug) return backPage.label;
  return item.value?.relatedEntries?.find(({ slug }) => slug === backPage.slug)?.id || 'previous item';
});

function getBackPage() {
  const fallback = { href: '/items', label: 'Items', fromReferrer: false };
  if (!document.referrer) return fallback;
  const previous = new URL(document.referrer);
  if (previous.origin !== location.origin) return fallback;
  const path = previous.pathname.replace(/\/+$/, '') || '/';
  const slug = path.match(/^\/item\/([a-z0-9-]+)$/)?.[1];
  const label = Object.hasOwn(pageLabels, path) ? pageLabels[path] : null;
  if (!label && (!slug || slug === props.slug)) return fallback;
  return { href: path + previous.search, label, slug, fromReferrer: true };
}

function goBack(event) {
  const canGoBack = window.navigation?.canGoBack ?? window.history.length > 1;
  if (!backPage.fromReferrer || !canGoBack || event.button !== 0
    || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  window.history.back();
}

const definition = computed(() => activeVariant.value && bucket.value.definitions[activeVariant.value.id]);
const availableMaps = computed(() => (bucket.value?.maps || [])
  .map((map) => ({ ...map, count: item.value?.mapCounts?.[map.id] ?? 0 }))
  .filter(({ count }) => count > 0));
function mapSearchHref(mapId) {
  const params = new URLSearchParams({ map: mapId });
  const variants = item.value.variants?.filter(({ maps }) => maps.includes(mapId)) || [item.value];
  for (const { id } of variants) params.append('item', id);
  return `/map?${params}`;
}

function variantLabel(variant) {
  if (variant.slug === item.value.slug) return variant.name;
  const prefix = `${item.value.id}.`;
  const suffix = variant.id.startsWith(prefix) ? variant.id.slice(prefix.length) : variant.id;
  return `${variant.name} · ${suffix.replaceAll('.', ' › ')}`;
}

function updateVariantUrl() {
  const url = new URL(location.href);
  url.pathname = `/item/${itemSlug.value}`;
  if (variantSlug.value && variantSlug.value !== itemSlug.value) url.searchParams.set('variant', variantSlug.value);
  else url.searchParams.delete('variant');
  if (url.href !== location.href) history.replaceState(history.state, '', url);
}
const parents = computed(() => {
  if (!definition.value) return [];
  const ancestors = [];
  const seen = new Set([activeVariant.value.id]);
  for (let id = definition.value.parent; id && !seen.has(id);) {
    const parent = bucket.value.definitions[id];
    if (!parent) break;
    ancestors.push({ id, ...parent });
    seen.add(id);
    id = parent.parent;
  }
  return ancestors;
});

async function fetchBucket(slug) {
  const response = await fetch(`/api/item-definitions/${itemDefinitionBucket(slug)}.json`);
  if (!response.ok) throw new Error('Could not load item definitions');
  return response.json();
}

onMounted(async () => {
  try {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(props.slug)) return;
    const source = await fetchBucket(props.slug);
    const canonical = source.items[props.slug]?.groupSlug || props.slug;
    bucket.value = itemDefinitionBucket(canonical) === itemDefinitionBucket(props.slug)
      ? source : await fetchBucket(canonical);
    itemSlug.value = canonical;
    if (item.value?.variants?.length) {
      const requested = canonical === props.slug ? new URLSearchParams(location.search).get('variant') : props.slug;
      variantSlug.value = item.value.variants.some(({ slug }) => slug === requested) ? requested : canonical;
      updateVariantUrl();
    }
    if (item.value) document.title = `${item.value.name} | Gruntz Mapper`;
  } catch {
    loadError.value = true;
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped>
.item-details { width:min(100%, 880px); margin-inline:auto; }
.catalog-link { display:inline-flex; align-items:center; gap:var(--space-2); color:var(--color-positive-outline); text-decoration:none; }
.catalog-link .q-icon { font-size:1em; }
.catalog-link > span { text-decoration:underline; text-underline-offset:.2em; overflow-wrap:anywhere; }
.item-heading { margin-block:var(--space-4); }
.item-details h1 { margin:var(--space-3) 0 var(--space-2); font-size:clamp(26px, 5vw, 38px); line-height:1.1; overflow-wrap:anywhere; }
.item-details h2 { margin:var(--space-4) 0 var(--space-3); font-size:20px; line-height:1.25; }
.item-summary { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(100%, 250px), 1fr)); gap:var(--space-3); margin:0; }
.item-summary > div,.inherited-definitions > details { padding:var(--space-3); border:1px solid var(--color-border-subtle); border-radius:var(--radius-panel); background:var(--color-surface-panel); }
.item-summary dt,.item-heading code { color:var(--color-text-soft); }
.item-summary dd { margin:var(--space-1) 0 0; }
.item-map-placements { display:grid; gap:var(--space-1); margin:0; padding:0; list-style:none; }
.item-map-placements li { display:flex; justify-content:space-between; gap:var(--space-2); }
.item-map-placements a,.related-entries a { color:var(--color-positive-outline); text-underline-offset:.18em; }
.related-entries { margin-block-end:var(--space-4); }
.related-entries ul { display:grid; gap:var(--space-1); margin:0; padding-inline-start:var(--space-4); }
.item-map-placements strong { font-variant-numeric:tabular-nums; }
.item-details code { overflow-wrap:anywhere; }
.item-variant-picker { display:grid; gap:var(--space-1); margin-bottom:var(--space-3); color:var(--color-text-soft); }
.item-variant-picker select { width:min(100%, 560px); min-height:var(--height-control-action); padding-inline:var(--space-2); color:var(--color-text-primary); background:var(--color-surface-control); border:1px solid var(--color-border-control); border-radius:var(--radius-control); color-scheme:dark; }
.inherited-definitions > details { margin-block:var(--space-2); }
.inherited-definitions summary { cursor:pointer; }
</style>
