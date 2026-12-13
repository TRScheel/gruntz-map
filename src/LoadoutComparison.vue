<template>
  <div class="loadout-comparison-page">
    <a class="loadout-comparison-back" href="/loadout">← Back to Loadout Builder</a>
    <ItemComparison v-if="slot" kind="loadout" :loadout-slot="slot.id" :loadout-map-id="mapId" :loadout-map-name="mapName" />
    <p v-else role="alert">Choose a slot from the Loadout Builder to compare compatible items.</p>
  </div>
</template>

<script setup>
import ItemComparison from './ItemComparison.vue';
import { loadoutSlots } from './loadout-slots.js';

const slotId = new URLSearchParams(window.location.search).get('slot') || '';
const query = new URLSearchParams(window.location.search);
const mapId = query.get('map') || '';
const mapName = query.get('mapName') || '';
const slot = loadoutSlots.find(({ id }) => id === slotId);
</script>

<style scoped>
.loadout-comparison-page { width:min(100%, 1440px); margin-inline:auto; }
.loadout-comparison-back { display:inline-block; margin-bottom:var(--space-3); color:var(--color-positive-outline); text-underline-offset:.18em; }
</style>
