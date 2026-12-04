<template>
  <footer class="site-attribution" :class="{ compact }">
    <span>GRUNTZ and its associated game content are the property of RocketWerkz. © RocketWerkz.</span>
    <span>Gruntz Mapper is an independent fan-made project. <a href="https://ahwoo.com/app/118197/gruntz" target="_blank" rel="noopener noreferrer">Visit the official GRUNTZ site</a>.</span>
    <span class="game-build">Game build {{ gameVersion || 'unavailable' }}</span>
  </footer>
</template>

<script setup>
import { onMounted, ref } from 'vue';

defineProps({ compact: Boolean });
const gameVersion = ref('');
onMounted(async () => {
  try {
    const response = await fetch('/api/health.json');
    if (response.ok) gameVersion.value = (await response.json()).gameVersion || '';
  } catch { /* Attribution stays visible if game metadata cannot load. */ }
});
</script>

<style scoped>
.site-attribution { display:grid; flex:none; gap:var(--space-1); margin-block-start:auto; padding:var(--space-4); color:var(--color-text-soft); font-size:11px; text-align:center; }
.site-attribution a { color:var(--color-positive-outline); }
.site-attribution.compact { padding:var(--space-3) var(--space-1) 0; text-align:start; }
.game-build { font-variant-numeric:tabular-nums; }
</style>
