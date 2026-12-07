<template>
  <section class="practice-carry" aria-label="Hands and inventory">
    <div class="practice-carry-hands" role="group" aria-label="Hands">
      <slot name="before-hands" />
      <button v-for="[side, name] in hands" :key="side" type="button" class="practice-slot" :aria-pressed="activeHand === side"
        :aria-label="`${name}, ${itemName(held[side])}`" :title="itemName(held[side])" @click="selectHand(side, $event)">
        <slot name="hand" :item="held[side]" :side="side">
          <span>{{ name }}</span>
          <slot name="item-icon" :item="held[side]" />
          <strong>{{ itemName(held[side]) }}</strong>
          <small v-if="itemDetail?.(held[side])">{{ itemDetail(held[side]) }}</small>
        </slot>
      </button>
      <slot name="after-hands" />
    </div>
    <slot name="inventory">
      <div class="practice-carry-inventory-block">
      <div class="practice-carry-inventory" role="group" aria-label="Inventory">
        <button v-for="{ item, index } in visibleSlots" :key="index" type="button" class="practice-slot"
          :aria-label="`Inventory ${index + 1}, ${itemName(item)}`" :disabled="!item && !held[activeHand]" @click="$emit('swap', index)">
          <span>Inventory {{ index + 1 }}</span>
          <slot name="item-icon" :item="item" />
          <strong>{{ itemName(item) }}</strong>
          <small v-if="itemDetail?.(item)">{{ itemDetail(item) }}</small>
        </button>
      </div>
      </div>
    </slot>
    <div class="practice-carry-help">
      <small>Select a hand, then tap an inventory slot to swap its contents with that hand.</small>
      <q-btn v-if="canPass" flat dense no-caps label="Pass to other hand"
        :disable="!held[activeHand] || !!held[otherHand]" @click="$emit('pass', otherHand)" />
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  held: { type: Object, required: true },
  inventory: { type: Array, required: true },
  itemName: { type: Function, required: true },
  itemDetail: Function,
  indexes: Array,
  canPass: Boolean,
  rightHandFirst: Boolean,
});
const emit = defineEmits(['swap', 'pass', 'select-hand']);
const activeHand = defineModel('activeHand', { type: String, required: true });
const handNames = [['left', 'Left hand'], ['right', 'Right hand']];
const hands = computed(() => props.rightHandFirst ? handNames.toReversed() : handNames);
const otherHand = computed(() => activeHand.value === 'left' ? 'right' : 'left');
const visibleSlots = computed(() => props.inventory.flatMap((item, index) =>
  !props.indexes || props.indexes.includes(index) ? [{ item, index }] : []));

function selectHand(side, event) {
  emit('select-hand', side, event);
  if (!event.defaultPrevented) activeHand.value = side;
}
</script>

<style scoped>
.practice-carry { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,2fr); gap:var(--space-2) var(--space-3); padding:var(--space-2); border:1px solid var(--color-border-control); border-radius:var(--radius-panel); background:var(--color-surface-panel); }
.practice-carry-hands,.practice-carry-inventory { display:grid; gap:var(--space-1); }
.practice-carry-inventory-block { display:grid; min-width:0; }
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
