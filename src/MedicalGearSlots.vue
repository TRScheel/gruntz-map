<template>
  <template v-for="({ slot, short, label }, index) in slots" :key="slot || index">
    <button v-if="slot === 'menu'" type="button" class="hud-gear-slot" aria-label="Inventory menu" disabled>
      <q-icon name="menu" aria-hidden="true" />
    </button>
    <button v-else-if="containers[slot]" type="button" class="hud-gear-slot hud-gear-toggle"
      :aria-pressed="open[slot]" :aria-label="containers[slot]" :title="label + ' · ' + containers[slot]" @click="$emit('toggle', slot)">
      <MedicalItemSprite v-if="worn[slot]" :sprite="worn[slot].sprite" :atlas-scale="atlasScale" />
      <span v-else>{{ short }}</span>
    </button>
    <div v-else-if="slot" class="hud-gear-slot" :aria-label="worn[slot] ? label + ': ' + worn[slot].name : label"
      :title="worn[slot] ? label + ' · ' + worn[slot].name : label">
      <MedicalItemSprite v-if="worn[slot]" :sprite="worn[slot].sprite" :atlas-scale="atlasScale" />
      <span v-else>{{ short }}</span>
    </div>
    <div v-else aria-hidden="true"></div>
  </template>
</template>

<script setup>
import MedicalItemSprite from './MedicalItemSprite.vue';

defineProps({ slots: Array, worn: Object, containers: Object, open: Object, atlasScale: Number });
defineEmits(['toggle']);
</script>

<style scoped>
.hud-gear-slot {
  position:relative; width:100%; min-width:0; aspect-ratio:1; display:grid; place-items:center; padding:2px; overflow:hidden;
  border:1px solid var(--console-line); border-radius:3px; background:var(--console-key); color:var(--console-muted);
  font:inherit; font-size:.55rem; text-align:center;
}
.hud-gear-toggle { cursor:pointer; }
.hud-gear-toggle:hover,.hud-gear-toggle[aria-pressed='true'] { border-color:var(--console-accent); }
.hud-gear-toggle[aria-pressed='true']::after { content:''; position:absolute; bottom:3px; right:3px; background:var(--console-accent); width:4px; height:4px; }
</style>
