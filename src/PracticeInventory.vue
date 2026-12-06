<template>
  <section class="practice-carry" aria-label="Hands and inventory">
    <div class="practice-carry-hands" role="group" aria-label="Hands">
      <button v-for="(name, side) in handNames" :key="side" type="button" class="practice-slot" :aria-pressed="activeHand === side"
        :aria-label="`${name}, ${itemName(held[side])}`" @click="activeHand = side">
        <span>{{ name }}</span><strong>{{ itemName(held[side]) }}</strong>
        <small v-if="itemDetail?.(held[side])">{{ itemDetail(held[side]) }}</small>
      </button>
    </div>
    <div class="practice-carry-inventory" role="group" aria-label="Inventory">
      <button v-for="(item, index) in inventory" :key="index" type="button" class="practice-slot"
        :aria-label="`Inventory ${index + 1}, ${itemName(item)}`" :disabled="!item && !held[activeHand]" @click="$emit('swap', index)">
        <span>Inventory {{ index + 1 }}</span><strong>{{ itemName(item) }}</strong>
        <small v-if="itemDetail?.(item)">{{ itemDetail(item) }}</small>
      </button>
    </div>
    <div class="practice-carry-help">
      <small>Select a hand, then tap an inventory slot to swap its contents with that hand.</small>
      <q-btn v-if="canPass" flat dense no-caps label="Pass to other hand"
        :disable="!held[activeHand] || !!held[otherHand]" @click="$emit('pass', otherHand)" />
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';

defineProps({
  held: { type: Object, required: true },
  inventory: { type: Array, required: true },
  itemName: { type: Function, required: true },
  itemDetail: Function,
  canPass: Boolean,
});
defineEmits(['swap', 'pass']);
const activeHand = defineModel('activeHand', { type: String, required: true });
const handNames = { left: 'Left hand', right: 'Right hand' };
const otherHand = computed(() => activeHand.value === 'left' ? 'right' : 'left');
</script>

<style scoped>
.practice-carry { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,2fr); gap:var(--space-2) var(--space-3); padding:var(--space-2); border:1px solid var(--color-border-control); border-radius:var(--radius-panel); background:var(--color-surface-panel); }
.practice-carry-hands,.practice-carry-inventory { display:grid; gap:var(--space-1); }
.practice-carry-hands { grid-template-columns:repeat(2,minmax(0,1fr)); }
.practice-carry-inventory { grid-template-columns:repeat(auto-fit,minmax(min(72px,100%),1fr)); }
.practice-carry-help { grid-column:1 / -1; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:var(--space-1) var(--space-3); }
.practice-slot { min-width:0; min-height:var(--height-control-action); padding:var(--space-1); border:1px solid var(--color-border-control); border-radius:var(--radius-control); color:var(--color-text-primary); background:var(--color-surface-control); text-align:left; cursor:pointer; overflow-wrap:anywhere; }
.practice-slot[aria-pressed='true'] { border-color:var(--color-positive); box-shadow:inset 0 0 0 1px var(--color-positive); }
.practice-slot:disabled { cursor:default; }
.practice-slot :is(span,strong,small) { display:block; font-size:.75rem; line-height:1.25; }
.practice-slot span { color:var(--color-text-soft); }
.practice-slot:focus-visible { outline:2px solid var(--color-positive-outline); outline-offset:2px; }
@media (max-width:760px) { .practice-carry { grid-template-columns:minmax(0,1fr); } }
</style>
