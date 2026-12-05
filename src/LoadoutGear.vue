<template>
  <div class="gear-heading">
    <span>
      <small v-if="kindLabel">{{ kindLabel }}</small>
      <a v-if="item.slug" :href="`/item/${item.slug}`" :data-source="source.kind">{{ item.name }}</a>
      <span v-else :data-source="source.kind">{{ item.name }}</span>
      <span v-if="pillLabel">{{ pillLabel }}</span>
      <small v-if="item.rounds !== undefined"> · {{ item.rounds }} rounds</small>
    </span>
    <q-btn v-if="visibleChildren?.length" flat dense round
      :icon="expanded ? 'expand_less' : 'expand_more'"
      :aria-label="`${expanded ? 'Hide' : 'Show'} contents of ${item.name}`"
      :aria-expanded="expanded" :aria-controls="contentsId" @click="expanded = !expanded" />
  </div>
  <LoadoutSourceChoice :source="source" :name="item.name" :data-source="source.kind" @select="$emit('select-source', item, $event)" />
  <small v-if="capacity && !pillLabel" class="gear-capacity">{{ capacity }}</small>
  <ul v-if="visibleChildren?.length" v-show="expanded" :id="contentsId">
    <template v-if="expanded || !pillLabel">
      <li v-for="(child, index) in visibleChildren" :key="`${index}-${child.slug}`">
        <LoadoutGear :item="child" :catalog="catalog" :sources="sources" @select-source="(item, id) => $emit('select-source', item, id)" />
      </li>
    </template>
  </ul>
</template>

<script setup>
import { computed, ref, useId } from 'vue';
import LoadoutSourceChoice from './LoadoutSourceChoice.vue';
import { pillBottleLabel } from './loadout-pill-bottles.js';
import { storageCapacityLabel } from './loadout-storage.js';

const props = defineProps({
  item: { type: Object, required: true },
  catalog: { type: Map, required: true },
  sources: { type: Map, required: true },
});
defineEmits(['select-source']);
const expanded = ref(!pillBottleLabel(props.item));
const contentsId = useId();
const labels = { Attach: 'Attached', Load: 'Loaded', Cell: 'Cell' };
const kindLabel = computed(() => labels[props.item.kind]);
const pillLabel = computed(() => pillBottleLabel(props.item));
const source = computed(() => props.sources.get(props.item));
const capacity = computed(() => storageCapacityLabel(props.catalog.get(props.item.slug)?.storage, props.item.children));
const visibleChildren = computed(() => props.item.children);
</script>

<style scoped>
small { margin-inline-end:var(--space-1); color:var(--color-text-muted); }
.gear-heading { display:flex; align-items:center; gap:var(--space-1); }
.gear-capacity { display:block; }
ul { margin:var(--space-1) 0 0; padding-inline-start:var(--space-4); }
li { padding-block:var(--space-1); }
</style>
