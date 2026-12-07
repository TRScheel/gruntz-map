<template>
  <section class="hud-inventory" aria-label="Nurse inventory">
    <div class="hud-worn" aria-label="Equipped items">
      <MedicalGearSlots :slots="equipmentSlots" :worn="worn" :containers="containers" :open="open"
        :atlas-scale="atlasScale" @toggle="$emit('toggle', $event)" />
    </div>
    <div v-if="groups.length" class="hud-containers" aria-label="Open containers">
      <section v-for="group in groups.filter(({ slot }) => open[slot])" :key="group.slot" :aria-label="group.name">
        <div class="hud-slot-grid" :aria-label="group.name" role="group">
          <button v-for="index in group.indexes" :key="index" type="button" class="hud-slot"
            :aria-label="`Inventory ${index + 1}, ${itemName(items[index])}`" :title="itemName(items[index])"
            :disabled="!items[index] && !holding" @click="$emit('swap', group, index, $event)">
            <slot v-if="items[index]" name="item" :item="items[index]" />
            <small v-if="itemCount(items[index]) != null" aria-hidden="true">{{ itemCount(items[index]) }}</small>
          </button>
        </div>
      </section>
    </div>
  </section>
</template>

<script setup>
import MedicalGearSlots from './MedicalGearSlots.vue';

defineProps({ worn: Object, groups: Array, items: Array, holding: Boolean, itemName: Function, itemCount: Function,
  containers: Object, open: Object, atlasScale: Number });
defineEmits(['swap', 'toggle']);

const equipmentSlots = [
  {}, { slot: 'Head', short: 'HEAD', label: 'Head' }, { slot: 'EarRight', short: 'EAR R', label: 'Right ear' },
  { slot: 'Eyes', short: 'EYES', label: 'Eyes' }, { slot: 'Mask', short: 'MASK', label: 'Mask' }, { slot: 'EarLeft', short: 'EAR L', label: 'Left ear' },
  { slot: 'Uniform', short: 'UNI', label: 'Uniform' }, { slot: 'Suit', short: 'SUIT', label: 'Suit' }, { slot: 'Gloves', short: 'HAND', label: 'Gloves' },
  { slot: 'menu' }, { slot: 'Shoes', short: 'FEET', label: 'Boots' }, { slot: 'SuitStorage', short: 'S.ST', label: 'Suit storage' },
];
</script>

<style scoped>
.hud-inventory {
  --slot:46px;
  display:grid; grid-template-columns:minmax(0,3fr) minmax(0,7fr); gap:clamp(5px,1vw,14px);
  align-items:end; min-width:0; width:min(100%,505px);
}
.hud-worn { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:3px; }
.hud-containers { display:flex; min-width:0; flex-direction:column; gap:clamp(5px,1.3vh,15px); align-self:end; }
.hud-slot-grid { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); gap:3px; }
.hud-slot {
  position:relative; width:100%; min-width:0; aspect-ratio:1; display:grid; place-items:center; padding:2px; overflow:hidden;
  border:1px solid var(--console-line); border-radius:3px; background:var(--console-key); color:var(--console-muted);
  font:inherit; font-size:.55rem; text-align:center;
}
button.hud-slot:not(:disabled) { cursor:pointer; }
button.hud-slot:hover:not(:disabled) { border-color:var(--console-accent); }
.hud-slot small { position:absolute; top:0; right:3px; color:var(--console-ink); font-size:.65rem; }
@media (orientation:portrait) and (max-width:720px) {
  .hud-inventory { grid-template-columns:minmax(0,1fr); align-items:start; gap:7px; }
  .hud-worn { width:min(100%, calc(var(--slot) * 3)); }
  .hud-slot :deep(.console-sprite) { transform:scale(.8); }
}
@media (orientation:landscape) and (max-height:520px) {
  .hud-inventory,.hud-containers { gap:4px; }
}
</style>
