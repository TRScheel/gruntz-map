<template>
  <label v-if="source.options.length > 1" class="loadout-source-choice">
    <span class="sr-only">{{ `Source for ${name}` }}</span>
    <select :value="source.selected" @change="$emit('select', $event.target.value)">
      <option v-if="!source.selected" value="" disabled>Choose source</option>
      <option v-for="option in source.options" :key="option.id" :value="option.id">{{ option.label }}</option>
    </select>
  </label>
  <span v-else class="loadout-source-label">{{ source.label }}</span>
</template>

<script setup>
defineProps({
  source: { type: Object, required: true },
  name: { type: String, required: true },
});
defineEmits(['select']);
</script>

<style scoped>
.loadout-source-choice { display:inline-block; min-width:0; max-width:100%; }
.loadout-source-choice select { display:block; width:100%; min-height:var(--height-control-dense); padding-inline:var(--space-control); border:1px solid var(--color-border-control); border-radius:var(--radius-control); color:inherit; background:var(--color-surface-control); color-scheme:dark; font:inherit; }
.loadout-source-choice option { color:var(--color-text-primary); }
.loadout-source-label { font-size:.8125rem; }
.sr-only { position:absolute; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }
</style>
