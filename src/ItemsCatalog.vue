<template>
  <main class="items-catalog">
    <h1>Items</h1>
    <q-input v-model="query" label="Search items" placeholder="Try “screwdriver” or “rifle”"
      dark outlined clearable :debounce="120" class="item-search">
      <template #prepend><q-icon name="search" aria-hidden="true" /></template>
    </q-input>
    <div v-if="catalog" class="item-map-filters" role="group" aria-label="Filter items by map">
      <q-btn v-for="{ id, name } in mapFilters" :key="id" :label="name" :aria-pressed="selectedMap === id"
        :color="selectedMap === id ? 'positive' : 'dark'" dense no-caps unelevated @click="selectedMap = id" />
    </div>
    <p v-if="loading" class="item-catalog-status" role="status">Loading items…</p>
    <p v-else-if="loadError" class="item-catalog-status" role="alert">{{ loadError }}</p>
    <template v-else>
      <p v-if="matchingItems.length" class="item-catalog-status" role="status">
        {{ matchingItems.length.toLocaleString() }} {{ matchingItems.length === 1 ? 'item' : 'items' }}
      </p>
      <p v-else class="item-catalog-status" role="status">{{ emptyMessage }}</p>
      <q-tree v-if="tree.length" v-model:expanded="expanded" :nodes="tree" node-key="key" dark dense no-transition
        color="grey-5" class="item-tree" aria-label="Items by category">
        <template #default-header="{ node }">
          <q-icon :name="node.children ? 'folder' : 'inventory_2'" class="item-tree-icon" aria-hidden="true" />
          <a v-if="node.slug" :href="`/item/${node.slug}`" :title="node.id" class="item-tree-link"
            @click.stop="saveView" @keydown.enter.stop>{{ node.label }}<span v-if="node.aliases?.length"> ({{ node.aliases.join(', ') }})</span></a>
          <span v-else>{{ node.label }}</span>
        </template>
      </q-tree>
    </template>
  </main>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue';

const savedView = window.history.state?.itemsView;
const catalog = shallowRef(null);
const query = ref(savedView?.query ?? '');
const selectedMap = ref(savedView?.selectedMap ?? '');
const expanded = ref([]);
const browseExpanded = ref([]);
const loading = ref(true);
const loadError = ref('');
const mapFilters = computed(() => [{ id: '', name: 'All items' }, ...(catalog.value?.maps || [])]);

function saveView() {
  const itemsView = { query: query.value, selectedMap: selectedMap.value,
    expanded: [...expanded.value], browseExpanded: [...browseExpanded.value] };
  window.history.replaceState({ ...window.history.state, itemsView }, '');
}

function searchableText(value) {
  return value.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

const indexedItems = computed(() => {
  const items = catalog.value?.items || [];
  const bySlug = new Map(items.map((item) => [item.slug, item]));
  const groups = new Map((catalog.value?.groups || []).flatMap((group) =>
    group.variants.map(({ slug }) => [slug, group])));
  return items.flatMap((item) => {
    const group = groups.get(item.slug);
    if (group && group.slug !== item.slug) return [];
    const variants = group ? group.variants.map(({ slug }) => bySlug.get(slug)) : [item];
    const name = group?.name || item.name;
    return [{
      ...item, name,
      maps: group ? Object.keys(group.mapCounts) : item.maps,
      aliases: [...new Set(variants.flatMap(({ aliases }) => aliases || []))],
      searchTexts: variants.map((variant) => searchableText(
        [name, variant.name, ...(variant.aliases || []), ...variant.categories, variant.id].join(' '),
      )),
    }];
  });
});
const searchWords = computed(() => searchableText(query.value || '').split(' ').filter(Boolean));
const matchingItems = computed(() => indexedItems.value.filter((item) =>
  (!selectedMap.value || item.maps.includes(selectedMap.value))
  && item.searchTexts.some((text) => searchWords.value.every((word) => text.includes(word)))));
const tree = computed(() => {
  const root = [];
  const groups = new Map();
  for (const item of matchingItems.value) {
    let children = root;
    let groupKey = 'group';
    for (const category of item.categories) {
      groupKey += `/${category}`;
      let group = groups.get(groupKey);
      if (!group) {
        group = { key: groupKey, label: category, children: [] };
        groups.set(groupKey, group);
        children.push(group);
      }
      children = group.children;
    }
    children.push({ key: item.id, id: item.id, label: item.name, slug: item.slug, aliases: item.aliases });
  }
  for (const children of [root, ...Array.from(groups.values(), (group) => group.children)]) {
    children.sort((a, b) => Number(Boolean(b.children)) - Number(Boolean(a.children)) || a.label.localeCompare(b.label));
  }
  return root;
});

function categoryKeys(nodes) {
  return nodes.flatMap((node) => node.children ? [node.key, ...categoryKeys(node.children)] : []);
}

watch([tree, searchWords], ([nodes, words], [, previousWords]) => {
  if (words.length) {
    if (!previousWords.length) browseExpanded.value = [...expanded.value];
    expanded.value = categoryKeys(nodes);
  } else {
    const available = new Set(categoryKeys(nodes));
    const current = previousWords.length ? browseExpanded.value : expanded.value;
    expanded.value = current.filter((key) => available.has(key));
  }
});
const emptyMessage = computed(() => searchWords.value.length
  ? 'No items match your search.'
  : 'No fixed item placements were found on this map.');

onMounted(async () => {
  try {
    const response = await fetch('/api/items.json');
    if (!response.ok) throw new Error('The item catalog could not load.');
    catalog.value = await response.json();
    if (savedView) {
      await nextTick();
      expanded.value = savedView.expanded;
      browseExpanded.value = savedView.browseExpanded;
    }
  } catch {
    loadError.value = 'The item catalog could not load. Refresh to try again.';
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped>
.items-catalog { width:min(100%, 880px); margin-inline:auto; }
.items-catalog h1 { margin:0 0 var(--space-4); font-size:clamp(26px,5vw,38px); font-weight:750; line-height:1.1; }
.item-search { background:var(--color-surface-panel); }
.item-map-filters { display:flex; flex-wrap:wrap; gap:var(--space-2); margin-block:var(--space-3); }
.item-map-filters .q-btn { min-height:var(--height-control-dense); padding-inline:var(--space-field); }
.item-catalog-status { margin:var(--space-4) 0 var(--space-2); color:var(--color-text-soft); font-size:13px; }
.item-tree { padding:var(--space-2) var(--space-3); border:1px solid var(--color-border-subtle); border-radius:var(--radius-panel); background:var(--color-surface-panel); }
.item-tree :deep(.q-tree__node-header-content) { min-width:0; align-items:baseline; gap:var(--space-2); overflow-wrap:anywhere; }
.item-tree :deep(.q-tree__node--child) { padding-left:var(--space-4); }
.item-tree-icon { color:var(--color-text-muted); }
.item-tree-link { color:var(--color-positive-outline); text-underline-offset:.18em; }
.item-tree-link:hover,.item-tree-link:focus-visible { color:var(--color-white); }
@media (max-width: 600px) {
  .item-tree :deep(.q-tree__node--child) { padding-left:var(--space-2); }
}
</style>
