<template>
  <main class="checkerboard-page" aria-label="Checkerboard terrain">
    <div class="checkerboard-terrain" :style="terrainStyle" aria-hidden="true">
      <span v-for="tile in tileCount" :key="tile" class="checkerboard-tile">
        <FortificationSprite :sprite="grass" :atlas-scale="data.atlasScale" fit="tile" />
      </span>
    </div>
    <div class="checkerboard-grid" aria-hidden="true"></div>
  </main>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import data from 'virtual:fortifications';
import FortificationSprite from './FortificationSprite.vue';

defineProps({ fullScreen: Boolean });

const tileSize = 64;
const grass = data.sprites.grass[0];
const viewport = ref({ width: 0, height: 0 });
const columns = computed(() => Math.ceil(viewport.value.width / tileSize));
const rows = computed(() => Math.ceil(viewport.value.height / tileSize));
const tileCount = computed(() => columns.value * rows.value);
const terrainStyle = computed(() => ({
  '--columns': columns.value,
  gridTemplateColumns: `repeat(${columns.value}, ${tileSize}px)`,
}));
function updateViewport() {
  viewport.value = { width: window.innerWidth, height: window.innerHeight };
}

onMounted(() => {
  updateViewport();
  window.addEventListener('resize', updateViewport);
});
onBeforeUnmount(() => window.removeEventListener('resize', updateViewport));
</script>

<style scoped>
.checkerboard-page {
  position: fixed;
  z-index: 0;
  inset: 0;
  width: 100vw;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  background: #405134;
}
.checkerboard-terrain {
  position: absolute;
  inset: 0 auto auto 0;
  display: grid;
  grid-auto-rows: 64px;
  width: max-content;
  height: max-content;
}
.checkerboard-tile { position: relative; width: 64px; height: 64px; overflow: hidden; }
.checkerboard-grid {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image:
    linear-gradient(to right, #e1f1cf70 1px, transparent 1px calc(100% - 1px), #101611b3 calc(100% - 1px)),
    linear-gradient(to bottom, #e1f1cf70 1px, transparent 1px calc(100% - 1px), #101611b3 calc(100% - 1px));
  background-size: 64px 64px;
}
</style>
