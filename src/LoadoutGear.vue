<template>
  <div class="gear-heading">
    <span>
      <small v-if="kindLabel">{{ kindLabel }}</small>
      <a v-if="item.slug" :href="`/item/${item.slug}`">{{ item.name }}</a>
      <span v-else>{{ item.name }}</span>
      <span v-if="pillLabel">{{ pillLabel }}</span>
      <small v-if="item.rounds !== undefined"> · {{ item.rounds }} rounds</small>
    </span>
    <q-btn v-if="visibleChildren?.length" flat dense round
      :icon="expanded ? 'expand_less' : 'expand_more'"
      :aria-label="`${expanded ? 'Hide' : 'Show'} contents of ${item.name}`"
      :aria-expanded="expanded" :aria-controls="contentsId" @click="expanded = !expanded" />
  </div>
  <small v-if="capacity && !pillLabel" class="gear-capacity">{{ capacity }}</small>
  <ul v-if="visibleChildren?.length" v-show="expanded" :id="contentsId">
    <li v-for="(child, index) in visibleChildren" :key="`${index}-${child.slug}`">
      <LoadoutGear :item="child" :catalog="catalog" />
    </li>
  </ul>
</template>

<script setup>
import { computed, ref, useId } from 'vue';
import { isPill, pillBottleLabel } from './loadout-pill-bottles.js';
import { storageCapacityLabel } from './loadout-storage.js';

const props = defineProps({
  item: { type: Object, required: true },
  catalog: { type: Map, required: true },
});
const expanded = ref(true);
const contentsId = useId();
const labels = { Attach: 'Attached', Load: 'Loaded', Cell: 'Cell' };
const kindLabel = computed(() => labels[props.item.kind]);
const pillLabel = computed(() => pillBottleLabel(props.item));
const capacity = computed(() => storageCapacityLabel(props.catalog.get(props.item.slug)?.storage, props.item.children));
const visibleChildren = computed(() => pillLabel.value
  ? props.item.children.filter((child) => !isPill(child)) : props.item.children);
</script>

<style scoped>
small { margin-inline-end:var(--space-1); color:var(--color-text-muted); }
.gear-heading { display:flex; align-items:center; gap:var(--space-1); }
.gear-capacity { display:block; }
ul { margin:var(--space-1) 0 0; padding-inline-start:var(--space-4); }
li { padding-block:var(--space-1); }
</style>
