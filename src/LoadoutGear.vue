<template>
  <div class="gear-heading">
    <span>
      <small v-if="kindLabel">{{ kindLabel }}</small>
      <a v-if="source.slug" :href="`/item/${source.slug}`" :data-source="source.kind">{{ item.name }}</a>
      <span v-else :data-source="source.kind">{{ item.name }}</span>
      <span v-if="pillLabel">{{ pillLabel }}</span>
      <small v-if="item.rounds !== undefined"> · {{ item.rounds }} rounds</small>
    </span>
    <div class="gear-actions">
      <q-btn v-if="item.children?.length" type="button" flat dense round
        :icon="expanded ? 'expand_less' : 'expand_more'"
        :aria-label="`${expanded ? 'Hide' : 'Show'} contents of ${item.name}`"
        :aria-expanded="expanded" :aria-controls="contentsId" @click="expanded = !expanded" />
      <q-btn v-if="item.kind === 'With'" type="button" flat dense round icon="content_copy" :disable="!canDuplicate(parent, item)"
        :aria-label="`Duplicate ${item.name} in ${location}`" @click="$emit('duplicate-item', parent, item)" />
      <q-btn v-if="item.kind === 'With'" type="button" flat dense no-caps icon="drive_file_move" label="Move"
        :disable="!moveTargets(parent, item).length" :aria-label="`Move ${item.name} to another inventory`"
        @click="$emit('move-item', parent, item)" />
      <q-btn type="button" flat dense round icon="remove_circle_outline"
        :aria-label="`Remove ${item.name} from ${location}`" @click="$emit('remove')" />
    </div>
  </div>
  <LoadoutSourceChoice :source="source" :name="item.name" :data-source="source.kind" @select="$emit('select-source', item, $event)" />
  <small v-if="item.movedFrom" class="gear-moved-note">Moved from {{ item.movedFrom }}</small>
  <small v-if="item.recipe" class="gear-capacity">{{ recipeMixtureLabel(item) }}</small>
  <small v-if="capacity && !pillLabel" class="gear-capacity">{{ capacity }}</small>
  <q-btn v-if="capacity" flat dense no-caps icon="add" label="Pack item" :disable="full"
    :aria-label="`Pack item in ${item.name}`" @click="openPicker('pack')" />
  <q-btn v-for="action in gearActions(item)" :key="action.id" flat dense no-caps
    :icon="action.icon" :label="action.label" @click="openPicker(action.id)" />
  <q-btn v-if="destination" flat dense no-caps icon="link"
    :label="`Attach to ${destination === 'suit' ? 'outerwear' : 'uniform'}`"
    @click="$emit('attach-item', item, parent)" />
  <ul v-if="item.children?.length" v-show="expanded" :id="contentsId">
    <template v-if="expanded || !pillLabel">
      <li v-for="(child, index) in item.children" :key="`${index}-${child.slug}`">
        <LoadoutGear :item="child" :catalog="catalog" :sources="sources" :location="item.name"
          :parent="item" :attachment-target="attachmentTarget" :gear-actions="gearActions" :can-duplicate="canDuplicate"
          :move-targets="moveTargets"
          @select-source="(item, id) => $emit('select-source', item, id)"
          @remove="$emit('remove-child', item, index)" @remove-child="(parent, index) => $emit('remove-child', parent, index)"
          @open-picker="(target, action) => $emit('open-picker', target, action)"
          @duplicate-item="(container, gear) => $emit('duplicate-item', container, gear)"
          @move-item="(container, gear) => $emit('move-item', container, gear)"
          @attach-item="(item, parent) => $emit('attach-item', item, parent)" />
      </li>
    </template>
  </ul>
</template>

<script setup>
import { computed, ref, useId } from 'vue';
import LoadoutSourceChoice from './LoadoutSourceChoice.vue';
import { pillBottleLabel } from './loadout-pill-bottles.js';
import { recipeMixtureLabel } from './loadout-recipe-output.js';
import { storageCapacityLabel, storageIsFull } from './loadout-storage.js';

const props = defineProps({
  item: { type: Object, required: true },
  catalog: { type: Map, required: true },
  sources: { type: Map, required: true },
  location: { type: String, required: true },
  parent: { type: Object, required: true },
  attachmentTarget: { type: Function, required: true },
  gearActions: { type: Function, required: true },
  canDuplicate: { type: Function, required: true },
  moveTargets: { type: Function, required: true },
});
const emit = defineEmits(['select-source', 'remove', 'remove-child', 'open-picker', 'attach-item', 'duplicate-item', 'move-item']);
const expanded = ref(!pillBottleLabel(props.item));
const contentsId = useId();
const labels = { Attach: 'Attached', Load: 'Loaded', Cell: 'Cell' };
const kindLabel = computed(() => labels[props.item.kind]);
const pillLabel = computed(() => pillBottleLabel(props.item));
const source = computed(() => props.sources.get(props.item));
const storage = computed(() => props.catalog.get(source.value.slug)?.storage);
const capacity = computed(() => storageCapacityLabel(storage.value, props.item.children));
const full = computed(() => storageIsFull(storage.value, props.item.children, props.catalog, props.sources));
const destination = computed(() => props.attachmentTarget(props.item));

function openPicker(action) {
  expanded.value = true;
  emit('open-picker', props.item, action);
}
</script>

<style scoped>
small { margin-inline-end:var(--space-1); color:var(--color-text-muted); }
.gear-moved-note { display:block; margin-top:var(--space-1); color:var(--color-text-soft); }
.gear-heading { display:flex; align-items:flex-start; justify-content:space-between; gap:var(--space-1); }
.gear-heading > span { min-width:0; padding-top:var(--space-1); }
.gear-actions { display:flex; flex:none; color:var(--color-text-soft); }
.gear-capacity { display:block; }
ul { margin:var(--space-1) 0 0; padding-inline-start:var(--space-4); }
li { padding-block:var(--space-1); }
</style>
