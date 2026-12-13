<template>
  <span class="enemy-portrait" aria-hidden="true">
    <img v-if="sprite" :src="sprite" alt="" />
    <span v-else class="enemy-portrait-empty">?</span>
  </span>
</template>

<script setup>
defineProps({ sprite: String });
</script>

<style scoped>
.enemy-portrait { position: relative; display: grid; place-items: center; flex: 0 0 auto; width: 88px; height: 88px; overflow: hidden; image-rendering: pixelated; }
.enemy-portrait img { width: 80px; height: 80px; object-fit: contain; image-rendering: pixelated; }
.enemy-portrait-empty { color: var(--color-text-secondary); }
</style>
