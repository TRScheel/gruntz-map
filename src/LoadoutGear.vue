<template>
  <span>
    <small v-if="kindLabel">{{ kindLabel }}</small>
    <a v-if="item.slug" :href="`/item/${item.slug}`">{{ item.name }}</a>
    <span v-else>{{ item.name }}</span>
    <span v-if="pillLabel">{{ pillLabel }}</span>
    <small v-if="item.rounds !== undefined"> · {{ item.rounds }} rounds</small>
  </span>
  <ul v-if="visibleChildren?.length">
    <li v-for="(child, index) in visibleChildren" :key="index"><LoadoutGear :item="child" /></li>
  </ul>
</template>

<script setup>
import { computed } from 'vue';
import { isPill, pillBottleLabel } from './loadout-pill-bottles.js';

const props = defineProps({ item: { type: Object, required: true } });
const labels = { Attach: 'Attached', Load: 'Loaded', Cell: 'Cell' };
const kindLabel = computed(() => labels[props.item.kind]);
const pillLabel = computed(() => pillBottleLabel(props.item));
const visibleChildren = computed(() => pillLabel.value
  ? props.item.children.filter((child) => !isPill(child)) : props.item.children);
</script>

<style scoped>
small { margin-inline-end:var(--space-1); color:var(--color-text-muted); }
ul { margin:var(--space-1) 0 0; padding-inline-start:var(--space-4); }
li { padding-block:var(--space-1); }
</style>
