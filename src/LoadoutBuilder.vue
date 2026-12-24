<template>
  <main class="loadout-page">
    <header class="loadout-heading">
      <div>
        <h1>Loadout Builder</h1>
        <p>Choose equipment by slot and plan what to pack.</p>
      </div>
      <p v-if="started" class="loadout-count">{{ equippedCount }} of {{ slots.length }} slots filled</p>
    </header>
    <div v-if="ready" class="loadout-tools">
      <q-input v-if="started" v-model="loadoutName" dense dark outlined label="Loadout name" maxlength="120" :placeholder="defaultName" />
      <q-btn outline no-caps icon="folder_open" label="Load / Save" @click="libraryOpen = true" />
      <q-btn outline no-caps icon="undo" label="Undo" title="Ctrl+Z" :disable="!undoStack.length" @click="undo" />
      <q-btn outline no-caps icon="redo" label="Redo" title="Ctrl+Y" :disable="!redoStack.length" @click="redo" />
      <q-btn outline no-caps icon="link" label="Share link" :disable="!currentDocument" @click="shareLoadout(currentDocument)" />
      <q-btn outline no-caps icon="image" label="Image mode" :disable="!currentDocument" @click="imageOpen = true" />
    </div>
    <p v-if="loading" role="status">Loading gear…</p>
    <p v-else-if="!ready" role="alert">Loadout gear could not load. Refresh to try again.</p>
    <form v-else class="loadout-starting-gear" @submit.prevent="applyPreset">
      <h2>Starting gear</h2>
      <div class="loadout-starting-fields">
        <label>Game mode
          <select v-model="selectedMode">
            <option value="" disabled>Choose a mode</option>
            <option v-for="mode in startingGear.modes" :key="mode.id" :value="mode.id">{{ mode.name }}</option>
          </select>
        </label>
        <label>Map
          <select v-model="selectedMap">
            <option value="">Any map</option>
            <option v-for="map in startingGear.maps" :key="map.id" :value="map.id">{{ map.name }}</option>
          </select>
        </label>
        <label>Class
          <select v-model="selectedClass" :disabled="!selectedMode" @change="applyFirstPreset">
            <option value="" disabled>{{ selectedMode ? 'Choose a class' : 'Choose a mode first' }}</option>
            <optgroup v-for="[branch, options] in classGroups" :key="branch" :label="branch">
              <option v-for="{ id, label } in options" :key="id" :value="id">{{ label }}</option>
            </optgroup>
          </select>
        </label>
      </div>
      <div class="loadout-starting-actions">
        <q-btn type="submit" color="positive" unelevated no-caps :disable="!chosenPreset"
          :label="started ? 'Replace with starting gear' : 'Use starting gear'" />
        <q-btn v-if="!started" flat no-caps label="Start blank" @click="started = true" />
        <p v-if="selectedMode && !classGroups.size" role="status">No starting classes are listed for this mode and map.</p>
        <p v-else-if="activePresetName" role="status">Based on {{ activePresetName }}</p>
      </div>
    </form>
    <LoadoutStats v-if="ready && started" :draft="draft" :slots="slots" :catalog="bySlug" :source-plan="sourcePlan" @toggle-weapon="toggleWeaponSummary" />
    <div v-if="ready && started" class="loadout-groups">
      <section v-for="group in slotGroups" :key="group.title" class="loadout-group">
        <h2><q-icon :name="group.icon" aria-hidden="true" />{{ group.title }}</h2>
        <ul class="loadout-slots">
          <li v-for="slot in group.slots" :key="slot.id" class="loadout-slot">
            <div class="loadout-slot-heading">
              <button type="button" class="loadout-slot-button" :class="{ 'is-equipped': equipped[slot.id] }"
                :aria-label="`Choose ${slot.label.toLowerCase()}`" @click="openPicker(slot)">
                <span>
                  <span class="slot-label">{{ slot.label }}</span>
                  <strong :data-source="sourcePlan.byItem.get(draft[slot.id])?.kind">{{ equipped[slot.id]?.name || 'Empty' }}{{ pillBottleLabel(draft[slot.id]) }}</strong>
                </span>
                <span class="loadout-slot-edit"><q-icon :name="equipped[slot.id] ? 'edit' : 'add'" aria-hidden="true" /></span>
              </button>
              <q-btn v-if="equipped[slot.id]" type="button" flat dense round icon="remove_circle_outline" class="loadout-slot-remove"
                :aria-label="`Remove ${equipped[slot.id].name} from ${slot.label.toLowerCase()}`" @click="emptySlot(slot.id)" />
            </div>
            <div v-if="equipped[slot.id]" class="loadout-slot-details">
              <div class="loadout-slot-source">
                <a v-if="equipped[slot.id].slug" :href="`/item/${equipped[slot.id].slug}`">Item details</a>
                <LoadoutSourceChoice :source="sourcePlan.byItem.get(draft[slot.id])" :name="draft[slot.id].name"
                  :data-source="sourcePlan.byItem.get(draft[slot.id]).kind" @select="selectSource(draft[slot.id], $event)" />
              </div>
              <small v-if="draft[slot.id].movedFrom" class="gear-moved-note">Moved from {{ draft[slot.id].movedFrom }}</small>
              <template v-if="equipped[slot.id].storage">
                <div class="loadout-packing-heading">
                  <span class="loadout-capacity">{{ storageCapacityLabel(equipped[slot.id].storage, draft[slot.id].children) }}</span>
                  <button type="button" :aria-label="`Pack item in ${slot.label.toLowerCase()}`"
                    :disabled="containerIsFull(draft[slot.id])" @click="openContentsPicker(draft[slot.id], 'pack')">
                    <q-icon name="add" aria-hidden="true" /> Pack item
                  </button>
                </div>
              </template>
              <small v-if="draft[slot.id].recipe" class="loadout-capacity">{{ recipeMixtureLabel(draft[slot.id]) }}</small>
              <q-btn v-for="action in gearActions(draft[slot.id])" :key="action.id" flat dense no-caps
                :icon="action.icon" :label="action.label" @click="openContentsPicker(draft[slot.id], action.id)" />
              <div v-if="draft[slot.id].children?.length">
                <q-btn flat dense no-caps
                  :icon="slotContentsExpanded(slot.id) ? 'expand_less' : 'expand_more'"
                  :label="slotContentsExpanded(slot.id) ? 'Hide contents' : 'Show contents'"
                  :aria-expanded="slotContentsExpanded(slot.id)" :aria-controls="`loadout-contents-${slot.id}`"
                  @click="contentsOpen[slot.id] = !slotContentsExpanded(slot.id)" />
                <ul v-show="slotContentsExpanded(slot.id)" :id="`loadout-contents-${slot.id}`" class="loadout-packed">
                  <li v-for="(item, index) in draft[slot.id].children" :key="`${index}-${item.slug}`">
                    <LoadoutGear :item="item" :catalog="bySlug" :sources="sourcePlan.byItem" :location="slot.label.toLowerCase()"
                      :parent="draft[slot.id]" :attachment-target="attachmentTarget" :gear-actions="gearActions" :can-duplicate="canDuplicate"
                      :move-targets="moveTargets" @select-source="selectSource" @remove="removePackedItem(draft[slot.id], index)" @remove-child="removePackedItem"
                      @open-picker="openContentsPicker" @attach-item="moveAccessory" @duplicate-item="duplicateItem" @move-item="startMove" />
                  </li>
                </ul>
              </div>
            </div>
          </li>
        </ul>
      </section>
    </div>
    <q-dialog v-model="pickerOpen" aria-labelledby="loadout-picker-title">
      <q-card dark class="loadout-picker">
        <q-card-section class="loadout-picker-heading">
          <h2 id="loadout-picker-title">{{ pickerTitle }}</h2>
          <q-btn v-close-popup flat round dense icon="close" aria-label="Close gear picker" />
        </q-card-section>
        <q-card-section class="loadout-picker-body">
          <q-input v-model="search" autofocus dark outlined dense clearable label="Search gear" class="loadout-search">
            <template #prepend><q-icon name="search" aria-hidden="true" /></template>
          </q-input>
          <div v-if="pickerAction === 'pack'" class="loadout-recipe-filter">
            <q-btn flat dense no-caps icon="science" label="Saved recipe outputs" :aria-pressed="recipeOnly"
              :color="recipeOnly ? 'positive' : undefined" @click="recipeOnly = !recipeOnly; search = ''" />
          </div>
          <p v-if="!matches.length" role="status">
            <template v-if="!search && (recipeOnly || pickerAction === 'fill')">
              No compatible recipe outputs. Save a recipe with a packaging step in <a href="/chemistry/recipes">Chemistry Recipes</a>.
            </template>
            <template v-else>No gear matches this search.</template>
          </p>
          <q-virtual-scroll v-else :key="`${search}-${recipeOnly}`" :items="matches" :virtual-scroll-item-size="60" class="loadout-results">
            <template #default="{ item }">
              <q-item :key="item.id" clickable tag="button" type="button" class="loadout-option" @click="choose(item)">
                <q-item-section>
                  <q-item-label>{{ item.name }}</q-item-label>
                  <q-item-label caption :data-source="item.sourceKind">{{ item.sourceLabel }}</q-item-label>
                  <q-item-label v-if="item.recipe" caption>{{ recipeMixtureLabel(item) }}</q-item-label>
                  <q-item-label v-else-if="item.matchesGun" caption>Fits a gun in this loadout</q-item-label>
                </q-item-section>
                <q-item-section v-if="item.size" side>{{ item.size }}</q-item-section>
              </q-item>
            </template>
          </q-virtual-scroll>
        </q-card-section>
        <q-card-actions v-if="pickerAction === 'equip' && equipped[activeSlot?.id]">
          <q-btn flat no-caps label="Empty slot" @click="choose(null)" />
        </q-card-actions>
        <q-card-actions v-else-if="pickerAction === 'fill' && pickerTarget?.recipe?.fill">
          <q-btn v-close-popup flat no-caps label="Empty recipe contents" @click="delete pickerTarget.recipe" />
        </q-card-actions>
        <q-card-actions v-if="pickerAction === 'equip' && activeSlot" align="right">
          <q-btn outline no-caps icon="compare_arrows" label="Expanded comparison view" @click="openExpandedComparison" />
        </q-card-actions>
      </q-card>
    </q-dialog>
    <q-dialog v-model="moveOpen" aria-labelledby="loadout-move-title">
      <q-card dark class="loadout-dialog loadout-move-dialog">
        <q-card-section>
          <h2 id="loadout-move-title">Move {{ movingItem?.name }}</h2>
          <p v-if="movingParent">From {{ movingParent.name }}. The item keeps its current source, including starting gear.</p>
        </q-card-section>
        <q-list v-if="moveDestinations.length" separator class="loadout-move-destinations">
          <q-item v-for="destination in moveDestinations" :key="destination.id" clickable tag="button" type="button"
            @click="movePackedItem(destination)">
            <q-item-section>
              <q-item-label>{{ destination.label }}</q-item-label>
              <q-item-label caption>{{ destination.kind === 'slot' ? 'Equip in this empty slot' : storageCapacityLabel(gearDefinition(destination.container)?.storage, destination.container.children) }}</q-item-label>
            </q-item-section>
          </q-item>
        </q-list>
        <q-card-section v-else><p>No other inventory can hold this item right now.</p></q-card-section>
        <q-card-actions align="right"><q-btn v-close-popup flat no-caps label="Cancel" /></q-card-actions>
      </q-card>
    </q-dialog>
    <LoadoutLibrary v-if="ready" v-model="libraryOpen" :current="currentDocument" :slots="slots"
      @load="loadSavedDocument" @saved="loadoutName = $event" @share="shareLoadout" />
    <q-dialog v-model="shareOpen" aria-labelledby="loadout-share-title">
      <q-card dark class="loadout-dialog">
        <q-card-section>
          <h2 id="loadout-share-title">Share loadout</h2>
          <q-input :model-value="shareUrl" readonly dense dark outlined label="Loadout link" @focus="$event.target.select()" />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn v-close-popup flat no-caps label="Close" />
          <q-btn color="positive" unelevated no-caps icon="content_copy" label="Copy link" @click="copyLink" />
        </q-card-actions>
      </q-card>
    </q-dialog>
    <PngExportDialog v-model="imageOpen" title="Loadout image" :render-image="renderImage" />
  </main>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useQuasar } from 'quasar';
import LoadoutGear from './LoadoutGear.vue';
import LoadoutLibrary from './LoadoutLibrary.vue';
import LoadoutSourceChoice from './LoadoutSourceChoice.vue';
import LoadoutStats from './LoadoutStats.vue';
import PngExportDialog from './PngExportDialog.vue';
import { pillBottleLabel } from './loadout-pill-bottles.js';
import { storageAccepts, storageCapacityLabel, storageIsFull } from './loadout-storage.js';
import { duplicatePackedGear, fillLoadoutSource, formatPurchaseCost, initialGear, loadoutSourceOptions, planLoadoutSources, restoreStartingSources, sourceLabels } from './loadout-sources.js';
import { loadoutFileName, makeLoadoutLink, readLoadoutLink, validateLoadoutDocument } from './loadout-documents.js';
import { drawLoadoutImage } from './loadout-image.js';
import { readLoadoutRecipeOutputs, recipeMixtureLabel, recipeOutputAmount } from './loadout-recipe-output.js';
import { loadoutSlotGroups as slotGroups, loadoutSlots as slots } from './loadout-slots.js';

const $q = useQuasar();
const storageKey = 'gruntzmapper-loadout-v1';
const catalog = shallowRef([]);
const startingGear = shallowRef({ modes: [], maps: [], presets: [] });
const sourcing = shallowRef({ items: {}, atmMaps: [], qmMaps: [] });
const draft = ref({});
const contentsOpen = ref({});
const started = ref(false);
const selectedMode = ref('');
const selectedMap = ref('');
const selectedClass = ref('');
const activePreset = ref('');
const loading = ref(true);
const ready = ref(false);
const activeSlot = shallowRef(null);
const pickerAction = ref('equip');
const pickerTarget = shallowRef(null);
const pickerOpen = ref(false);
const moveOpen = ref(false);
const movingItem = shallowRef(null);
const movingParent = shallowRef(null);
const moveDestinations = shallowRef([]);
const search = ref('');
const recipeOnly = ref(false);
const recipeOutputs = shallowRef([]);
const purchaseCatalog = shallowRef(null);
const loadoutName = ref('');
const libraryOpen = ref(false);
const shareOpen = ref(false);
const shareUrl = ref('');
const imageOpen = ref(false);
const linkedPreview = ref(false);
const undoStack = shallowRef([]);
const redoStack = shallowRef([]);
let lastSnapshot = '';
let restoringHistory = false;
let draftBeforePreview = '';

const byId = computed(() => new Map(catalog.value.map((item) => [item.id, item])));
const bySlug = computed(() => new Map(catalog.value.map((item) => [item.slug, item])));
const equipped = computed(() => Object.fromEntries(Object.entries(draft.value)
  .map(([id, item]) => [id, bySlug.value.get(sourcePlan.value.byItem.get(item)?.slug) || item])));
const equippedCount = computed(() => Object.keys(draft.value).length);
const mapNames = computed(() => new Map(startingGear.value.maps.map(({ id, name }) => [id, name])));
const sourcePlan = computed(() => planLoadoutSources(draft.value, sourcing.value, selectedMap.value, mapNames.value));
const pickerTitle = computed(() => {
  if (pickerAction.value === 'pack') return `Pack ${pickerTarget.value?.name || ''}`;
  if (pickerAction.value === 'attach') return `Attach to ${pickerTarget.value?.name || ''}`;
  if (pickerAction.value === 'load') return `Load ${pickerTarget.value?.name || ''}`;
  if (pickerAction.value === 'fill') return `Fill ${pickerTarget.value?.name || ''} from a recipe`;
  return `Choose ${activeSlot.value?.label.toLowerCase() || ''}`;
});
const modePresets = computed(() => startingGear.value.presets.filter(({ modes }) => modes.includes(selectedMode.value)));
const availablePresets = computed(() => modePresets.value.filter(({ maps }) => !selectedMap.value || maps.includes(selectedMap.value)));
const chosenPreset = computed(() => availablePresets.value.find(({ id }) => id === selectedClass.value));
const classGroups = computed(() => {
  const names = new Map();
  for (const { name } of modePresets.value) names.set(name, (names.get(name) || 0) + 1);
  const options = availablePresets.value.map(({ id, name, branch }) => ({
    id, branch, label: names.get(name) > 1
      ? `${name} (${id.startsWith('Loadout.Anomaly.') ? 'Anomaly gear' : 'Standard gear'})`
      : name,
  }));
  const groups = new Map();
  for (const option of options.sort((a, b) => a.branch.localeCompare(b.branch) || a.label.localeCompare(b.label))) {
    if (!groups.has(option.branch)) groups.set(option.branch, []);
    groups.get(option.branch).push(option);
  }
  return groups;
});
const activePresetName = computed(() => startingGear.value.presets.find(({ id }) => id === activePreset.value)?.name);
const defaultName = computed(() => activePresetName.value ? `${activePresetName.value} loadout` : 'Loadout');
const currentDocument = computed(() => started.value ? {
  kind: 'gruntzmapper-loadout', version: 1, name: loadoutName.value.trim() || defaultName.value,
  map: selectedMap.value, mode: selectedMode.value, preset: activePreset.value, draft: draft.value,
} : null);

watch(availablePresets, (presets) => {
  if (!presets.some(({ id }) => id === selectedClass.value)) selectedClass.value = '';
});

function applyPreset() {
  const preset = chosenPreset.value;
  if (!preset) return;
  draft.value = Object.fromEntries(slots.flatMap(({ id, fits, gameSlot }) => {
    const item = preset.equipment[gameSlot || fits];
    return item ? [[id, initialGear(item)]] : [];
  }));
  contentsOpen.value = {};
  loadoutName.value = '';
  activePreset.value = preset.id;
  started.value = true;
}

function applyFirstPreset() {
  if (!started.value) applyPreset();
}

function findCatalogItem(entry) {
  const definition = String(entry?.definition || '');
  return byId.value.get(definition)
    || catalog.value.find((item) => item.name === entry?.name)
    || catalog.value.find((item) => item.id.split('.').at(-1) === definition.split('.').at(-1));
}

function slotForCaptured(entry, starterEquipment, reserved = new Set()) {
  const item = findCatalogItem(entry);
  if (!item) return slots.find((slot) => ['rightHand', 'leftHand', 'back', 'belt'].includes(slot.id) && !reserved.has(slot.id)) || null;
  const starterSlot = Object.entries(starterEquipment || {}).find(([, gear]) => gear?.slug === item.slug)?.[0];
  const starterTarget = slots.find(({ gameSlot, fits }) => (gameSlot || fits) === starterSlot);
  if (starterTarget && !reserved.has(starterTarget.id)) return starterTarget;
  const order = ['Head', 'Eyes', 'Mask', 'Ear', 'Uniform', 'Suit', 'Gloves', 'Shoes', 'Accessory', 'Id', 'Back', 'Belt', 'SuitStorage', 'Pocket', 'Hand'];
  const candidates = slots.filter((slot) => !reserved.has(slot.id) && item.slots.includes(slot.fits));
  candidates.sort((left, right) => order.indexOf(left.fits) - order.indexOf(right.fits));
  return candidates[0] || null;
}

function capturedGear(entry, starter = null) {
  const definition = findCatalogItem(entry);
  const availableStartingChildren = [...(starter?.children || [])];
  const children = (entry.contents || []).map((child) => {
    const index = availableStartingChildren.findIndex((candidate) => candidate.slug === findCatalogItem(child)?.slug);
    const childStarter = index >= 0 ? availableStartingChildren.splice(index, 1)[0] : null;
    return capturedGear(child, childStarter);
  });
  const isStarting = Boolean(starter && definition?.slug === starter.slug);
  return {
    ...(definition ? { slug: definition.slug } : {}),
    name: entry.name || definition?.name || entry.definition || 'Unknown item',
    spawned: isStarting,
    sourceId: isStarting ? 'spawn' : 'map',
    kind: entry.slot === 255 ? 'With' : undefined,
    rounds: entry.rounds ?? undefined,
    children: children.length ? children : undefined,
    capturedEntity: entry.id,
  };
}

function applyCapturedInventory(player) {
  const preset = startingGear.value.presets.find(({ id }) => id === player.loadoutId);
  const starterEquipment = preset?.equipment || {};
  const next = {};
  const reserved = new Set();
  for (const entry of player.inventory || []) {
    const target = slotForCaptured(entry, starterEquipment, reserved);
    if (!target) continue;
    const starter = starterEquipment[target.gameSlot || target.fits];
    next[target.id] = capturedGear(entry, starter);
    reserved.add(target.id);
  }
  draft.value = next;
  contentsOpen.value = {};
  started.value = true;
  activePreset.value = player.loadoutId;
  selectedClass.value = player.loadoutId;
  loadoutName.value = `${player.name || 'Player'} captured inventory`;
}

const candidates = computed(() => {
  const host = pickerTarget.value;
  if (pickerAction.value === 'attach') return attachmentCandidates(host);
  if (pickerAction.value === 'load') return magazineCandidates(host);
  if (pickerAction.value === 'fill' || recipeOnly.value) return [];
  if (pickerAction.value === 'pack') return catalog.value.filter((item) => canPack(host, item));
  const fits = activeSlot.value?.fits;
  return fits ? catalog.value.filter((item) => item.slots.includes(fits)) : [];
});
const compatibleMagazineIds = computed(() => {
  const ids = new Set();
  function visit(item) {
    for (const id of gearDefinition(item)?.compatibleMagazines || []) ids.add(id);
    for (const child of item.children || []) visit(child);
  }
  for (const item of Object.values(draft.value)) visit(item);
  return ids;
});

const candidateGroups = computed(() => {
  const groups = new Map();
  for (const item of candidates.value) {
    const key = item.name.trim().toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return [...groups.values()].map((group) => {
    const variants = group.sort((a, b) => a.id.length - b.id.length || a.id.localeCompare(b.id));
    const [canonical] = variants;
    const variantSlugs = variants.map(({ slug }) => slug);
    const options = loadoutSourceOptions({ slug: canonical.slug, variantSlugs }, sourcing.value, selectedMap.value, mapNames.value);
    const kinds = [...new Set(options.map(({ kind }) => kind))];
    const preferred = variants.find(({ slug }) => options.some((option) => option.slug === slug)) || canonical;
    const sourceTags = kinds.map((kind) => {
      const prices = options.filter((option) => option.kind === kind && (option.cost ?? option.price) != null)
        .map((option) => option.cost ?? option.price);
      if (!prices.length) return sourceLabels[kind];
      const min = Math.min(...prices);
      const max = Math.max(...prices);
      return `${sourceLabels[kind]} ${formatPurchaseCost(min)}${min === max ? '' : `–${formatPurchaseCost(max)}`}`;
    });
    return {
      ...preferred,
      variantSlugs,
      matchesGun: pickerAction.value !== 'load' && variants.some(({ id }) => compatibleMagazineIds.value.has(id)),
      sourceKind: kinds.length === 1 ? kinds[0] : kinds.length ? 'pending' : 'unavailable',
      sourceLabel: sourceTags.join(' · ') || sourceLabels.unavailable,
      terms: variants.map(({ name, id, slug, aliases }) => [name, id, slug, ...(aliases || [])].join(' ').toLowerCase()),
    };
  });
});
const availableRecipeOutputs = computed(() => {
  const host = pickerTarget.value;
  if (pickerAction.value !== 'pack' && pickerAction.value !== 'fill') return [];
  const capacity = gearDefinition(host)?.reagentCapacity || 0;
  return recipeOutputs.value.filter((item) => pickerAction.value === 'fill'
    ? item.recipe.form === 'bottle' && recipeOutputAmount(item) <= capacity
    : canPack(host, bySlug.value.get(item.slug)))
    .map((item) => ({
      ...item,
      sourceKind: 'craft',
      sourceLabel: `Saved recipe · ${item.folder}`,
      terms: [`${item.name} ${recipeMixtureLabel(item)} ${item.folder}`.toLowerCase()],
    }));
});
const matches = computed(() => {
  const terms = (search.value || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const gear = candidateGroups.value;
  return [...gear.filter(({ matchesGun }) => matchesGun), ...availableRecipeOutputs.value,
    ...gear.filter(({ matchesGun }) => !matchesGun)]
    .filter((item) => !terms.length || item.terms.some((text) => terms.every((term) => text.includes(term))));
});

function slotContentsExpanded(id) {
  return contentsOpen.value[id] ?? !pillBottleLabel(draft.value[id]);
}

function selectSource(item, id) {
  const choice = sourcePlan.value.byItem.get(item)?.options.find((option) => option.id === id);
  if (!choice) return;
  item.sourceId = id;
  if (!id.startsWith('included:')) {
    item.includedFrom = undefined;
    item.movedSource = undefined;
  }
  fillLoadoutSource(item, choice, bySlug.value);
  const slot = Object.keys(draft.value).find((slotId) => draft.value[slotId] === item);
  if (slot && choice.includes?.length) contentsOpen.value[slot] = true;
}

function toggleWeaponSummary(weapon) {
  const hidden = !weapon.hidden;
  for (const item of weapon.gearItems || []) item.hideFromWeaponSummary = hidden || undefined;
  draft.value = { ...draft.value };
}

function gearDefinition(item) {
  return bySlug.value.get(sourcePlan.value.byItem.get(item)?.slug || item?.slug);
}

function containerIsFull(item) {
  return storageIsFull(gearDefinition(item)?.storage, item?.children, bySlug.value, sourcePlan.value.byItem);
}

function canPack(container, definition) {
  const host = gearDefinition(container);
  return storageAccepts(host?.storage, definition, container?.children, bySlug.value, sourcePlan.value.byItem, host?.size);
}

function canDuplicate(container, item) {
  return item.kind === 'With' && canPack(container, gearDefinition(item));
}

function containsItem(item, target) {
  return item === target || item.children?.some((child) => containsItem(child, target)) || false;
}

function moveTargets(sourceParent, item) {
  const destinations = [];
  const definition = gearDefinition(item);
  for (const slot of slots) {
    if (!draft.value[slot.id] && definition?.slots?.includes(slot.fits)) {
      destinations.push({ id: `slot-${slot.id}`, kind: 'slot', slot, label: `${slot.label}: Empty` });
    }
  }
  function visit(container, path, id) {
    if (container !== sourceParent && !containsItem(item, container) && canPack(container, definition)) {
      destinations.push({ id, kind: 'container', container, label: path.join(' › ') });
    }
    (container.children || []).forEach((child, index) => {
      if (['With', 'Attach'].includes(child.kind)) {
        visit(child, [...path, child.name], `${id}-${index}`);
      }
    });
  }
  for (const slot of slots) {
    const root = draft.value[slot.id];
    if (root) visit(root, [`${slot.label}: ${root.name}`], slot.id);
  }
  return destinations;
}

function startMove(parent, item) {
  movingParent.value = parent;
  movingItem.value = item;
  moveDestinations.value = moveTargets(parent, item);
  moveOpen.value = true;
}

function movePackedItem(destination) {
  const item = movingItem.value;
  const parent = movingParent.value;
  const index = parent?.children?.indexOf(item) ?? -1;
  const stillAvailable = moveTargets(parent, item).some((candidate) => candidate.kind === destination.kind
    && (candidate.kind === 'slot' ? candidate.slot.id === destination.slot?.id : candidate.container === destination.container));
  if (!item || index < 0 || !stillAvailable) return;
  const source = sourcePlan.value.byItem.get(item);
  const chosen = source?.options.find(({ id }) => id === source.selected);
  if (chosen?.id.startsWith('included:') && !item.movedSource) item.movedSource = structuredClone(chosen);
  item.movedFrom ||= parent.name;
  parent.children.splice(index, 1);
  if (destination.kind === 'slot') {
    draft.value[destination.slot.id] = item;
  } else {
    destination.container.children = [...(destination.container.children || []), item];
    const slot = slots.find(({ id }) => containsItem(draft.value[id], destination.container));
    if (slot) contentsOpen.value[slot.id] = true;
  }
  moveOpen.value = false;
  movingItem.value = null;
  movingParent.value = null;
}

function duplicateItem(container, item) {
  if (!canDuplicate(container, item)) return;
  container.children.push(duplicatePackedGear(item));
}

function attachmentCandidates(host) {
  const definition = gearDefinition(host);
  if (definition?.compatibleAttachments?.length) {
    const used = new Set((host.children || []).filter(({ kind }) => kind === 'Attach')
      .map((item) => gearDefinition(item)?.attachmentSlot));
    return definition.compatibleAttachments.map((id) => byId.value.get(id))
      .filter((item) => item?.attachmentSlot !== undefined && !used.has(item.attachmentSlot));
  }
  const categories = availableAccessoryCategories(host);
  return categories.length ? catalog.value.filter(({ accessoryCategory }) => categories.includes(accessoryCategory)) : [];
}

function magazineCandidates(host) {
  if (host?.children?.some(({ kind }) => kind === 'Load')) return [];
  const definition = gearDefinition(host);
  return definition?.boxMagazine ? (definition.compatibleMagazines || []).map((id) => byId.value.get(id)).filter(Boolean) : [];
}

function gearActions(item) {
  const actions = [];
  const definition = gearDefinition(item);
  if (attachmentCandidates(item).length) {
    actions.push({ id: 'attach', icon: 'add', label: definition?.ranged ? 'Add attachment' : 'Attach accessory' });
  }
  if (magazineCandidates(item).length) actions.push({ id: 'load', icon: 'add', label: 'Load magazine' });
  if (definition?.reagentCapacity) actions.push({ id: 'fill', icon: 'science', label: 'Fill from recipe' });
  return actions;
}

function availableAccessoryCategories(host) {
  const categories = gearDefinition(host)?.accessoryHost || [];
  const used = new Set((host?.children || []).filter(({ kind }) => kind === 'Attach')
    .map((item) => gearDefinition(item)?.accessoryCategory));
  if (host === draft.value.uniform && draft.value.accessory) used.add(gearDefinition(draft.value.accessory)?.accessoryCategory);
  return categories.filter((category) => !used.has(category));
}

function attachmentTarget(item) {
  if (item.kind !== 'With') return null;
  const category = gearDefinition(item)?.accessoryCategory;
  if (!category) return null;
  return ['uniform', 'suit'].find((id) => availableAccessoryCategories(draft.value[id]).includes(category));
}

function moveAccessory(item, parent) {
  const id = attachmentTarget(item);
  const index = parent.children.indexOf(item);
  if (!id || index === -1) return;
  parent.children.splice(index, 1);
  addContents(draft.value[id], item, 'Attach');
  contentsOpen.value[id] = true;
}

function addContents(container, item, kind) {
  container.children = [...(container.children || []), { ...item, kind }];
}

function showPicker() {
  search.value = '';
  recipeOnly.value = false;
  recipeOutputs.value = pickerAction.value === 'pack' || pickerAction.value === 'fill' ? readLoadoutRecipeOutputs(purchaseCatalog.value) : [];
  pickerOpen.value = true;
}

function openPicker(slot) {
  activeSlot.value = slot;
  pickerAction.value = 'equip';
  pickerTarget.value = null;
  showPicker();
}

function openExpandedComparison() {
  if (!activeSlot.value) return;
  try {
    localStorage.setItem(storageKey, JSON.stringify(readDraftState()));
  } catch {
    notify('The loadout could not be saved for the comparison page.');
    return;
  }
  const query = new URLSearchParams({ slot: activeSlot.value.id, map: selectedMap.value || '' });
  if (selectedMap.value) query.set('mapName', mapNames.value.get(selectedMap.value) || '');
  window.location.assign(`/loadout/compare?${query}`);
}

function openContentsPicker(item, action) {
  if (action === 'pack' && containerIsFull(item)) return;
  pickerTarget.value = item;
  pickerAction.value = action;
  showPicker();
}

function choose(item) {
  const host = pickerTarget.value;
  const action = pickerAction.value;
  if (action === 'fill') {
    if (!availableRecipeOutputs.value.some(({ id }) => id === item?.id)) return;
    host.recipe = { ...item.recipe, fill: true };
    pickerOpen.value = false;
    return;
  }
  const gear = item && {
    slug: item.slug, name: item.name, spawned: false, recipe: item.recipe,
    children: item.children ? structuredClone(item.children) : undefined,
    variantSlugs: item.variantSlugs?.length > 1 ? item.variantSlugs : undefined,
  };
  if (gear) {
    const options = loadoutSourceOptions(gear, sourcing.value, selectedMap.value, mapNames.value);
    if (options.length === 1) fillLoadoutSource(gear, options[0], bySlug.value);
  }
  if (action !== 'equip') {
    if (!item || (action === 'pack' && !canPack(host, bySlug.value.get(item.slug)))) return;
    const kind = { attach: 'Attach', load: 'Load', pack: 'With' }[action];
    addContents(host, gear, kind);
    const slot = Object.keys(draft.value).find((slotId) => draft.value[slotId] === host);
    if (slot) contentsOpen.value[slot] = true;
  } else if (item) {
    assignSlotItem(activeSlot.value.id, item);
  } else {
    emptySlot(activeSlot.value.id);
  }
  pickerOpen.value = false;
}

function assignSlotItem(slotId, item) {
  const slot = slots.find(({ id }) => id === slotId);
  if (!slot || !item?.slots?.includes(slot.fits)) return false;
  const variants = item.variantSlugs?.length ? item.variantSlugs : [item.slug];
  if (variants.includes(draft.value[slotId]?.slug)) return true;
  const gear = {
    slug: item.slug, name: item.name, spawned: false, recipe: item.recipe,
    children: item.children ? structuredClone(item.children) : undefined,
    variantSlugs: variants.length > 1 ? variants : undefined,
  };
  const options = loadoutSourceOptions(gear, sourcing.value, selectedMap.value, mapNames.value);
  if (options.length === 1) fillLoadoutSource(gear, options[0], bySlug.value);
  const packed = item.storage ? draft.value[slotId]?.children?.filter(({ kind, includedFrom }) => kind === 'With' && !includedFrom) : undefined;
  gear.children = [...(gear.children || []), ...(packed || [])];
  draft.value[slotId] = gear;
  delete contentsOpen.value[slotId];
  return true;
}

function emptySlot(id) {
  delete draft.value[id];
  delete contentsOpen.value[id];
}

function removePackedItem(container, index) {
  container.children.splice(index, 1);
}

function readDraftState() {
  return {
    draft: draft.value, started: started.value, mode: selectedMode.value, map: selectedMap.value,
    role: selectedClass.value, preset: activePreset.value, name: loadoutName.value, sourceVersion: 1,
  };
}

function restoreDraftState(state) {
  selectedMode.value = startingGear.value.modes.some(({ id }) => id === state.mode) ? state.mode : '';
  selectedMap.value = mapNames.value.has(state.map) ? state.map : '';
  activePreset.value = state.preset || '';
  draft.value = state.draft;
  started.value = state.started;
  loadoutName.value = state.name || '';
  selectedClass.value = state.role || '';
  contentsOpen.value = {};
}

function applyDocument(document) {
  restoreDraftState({ ...document, started: true, role: document.preset });
}

function loadSavedDocument(document) {
  if (linkedPreview.value) {
    linkedPreview.value = false;
    const url = new URL(location.href);
    url.hash = '';
    history.replaceState(history.state, '', url);
  }
  applyDocument(document);
}

watch([draft, started, selectedMode, selectedMap, selectedClass, activePreset, loadoutName], () => {
  if (!ready.value) return;
  const snapshot = JSON.stringify(readDraftState());
  if (snapshot !== lastSnapshot && lastSnapshot && !restoringHistory) {
    undoStack.value = [...undoStack.value.slice(-39), lastSnapshot];
    redoStack.value = [];
  }
  lastSnapshot = snapshot;
  if (linkedPreview.value) return;
  try {
    localStorage.setItem(storageKey, snapshot);
  } catch {
    // The loadout remains available for this visit when storage is disabled.
  }
}, { deep: true });

async function traverseHistory(from, to) {
  const snapshot = from.value.at(-1);
  if (!snapshot || restoringHistory) return;
  restoringHistory = true;
  to.value = [...to.value, lastSnapshot];
  from.value = from.value.slice(0, -1);
  restoreDraftState(JSON.parse(snapshot));
  await nextTick();
  restoringHistory = false;
}

function undo() { return traverseHistory(undoStack, redoStack); }
function redo() { return traverseHistory(redoStack, undoStack); }

function keyboardHistory(event) {
  if ((!event.ctrlKey && !event.metaKey) || event.altKey || event.defaultPrevented) return;
  if (event.target.closest?.('input, textarea, select, [contenteditable]') || pickerOpen.value || moveOpen.value || libraryOpen.value || shareOpen.value || imageOpen.value) return;
  const key = event.key.toLowerCase();
  if (key !== 'z' && key !== 'y') return;
  const forward = key === 'y' || event.shiftKey;
  if (!(forward ? redoStack.value : undoStack.value).length) return;
  event.preventDefault();
  if (forward) redo();
  else undo();
}

function notify(message, color = 'negative') {
  $q.notify({ message, color, position: 'bottom' });
}

async function shareLoadout(document) {
  try {
    shareUrl.value = await makeLoadoutLink(validateLoadoutDocument(document, slots));
    shareOpen.value = true;
  } catch (error) { notify(error.message); }
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(shareUrl.value);
    notify('Loadout link copied.', 'positive');
  } catch {
    notify('Select the link and copy it manually.', 'warning');
  }
}

async function loadSharedDocument() {
  const url = location.href;
  try {
    const shared = await readLoadoutLink(url, slots);
    if (url !== location.href) return;
    if (shared) {
      if (!linkedPreview.value) draftBeforePreview = JSON.stringify(readDraftState());
      linkedPreview.value = true;
      applyDocument(shared);
    } else if (linkedPreview.value && draftBeforePreview) {
      linkedPreview.value = false;
      restoreDraftState(JSON.parse(draftBeforePreview));
    } else {
      return;
    }
    lastSnapshot = JSON.stringify(readDraftState());
    undoStack.value = [];
    redoStack.value = [];
  } catch (error) { notify(error.message); }
}

function renderImage() {
  const canvas = document.createElement('canvas');
  const mode = startingGear.value.modes.find(({ id }) => id === selectedMode.value)?.name;
  const context = [activePresetName.value, mode, mapNames.value.get(selectedMap.value)].filter(Boolean).join(' · ');
  const name = currentDocument.value?.name || 'Loadout';
  drawLoadoutImage(canvas, {
    draft: draft.value, slots, catalog: bySlug.value, sourcePlan: sourcePlan.value, name, context,
  });
  return { canvas, filename: `${loadoutFileName(name)}.png` };
}

onMounted(async () => {
  document.title = 'Loadout Builder | Gruntz Mapper';
  window.addEventListener('keydown', keyboardHistory);
  try {
    const responses = await Promise.all(['/api/loadout.json', '/api/loadout-presets.json', '/api/loadout-sources.json', '/api/purchases.json']
      .map((url) => fetch(url)));
    if (responses.slice(0, 3).some((response) => !response.ok)) throw new Error('Loadout gear is unavailable');
    [catalog.value, startingGear.value, sourcing.value, purchaseCatalog.value] = await Promise.all(responses.map((response) => response.ok ? response.json() : null));
    const query = new URLSearchParams(window.location.search);
    const requestedMode = query.get('mode') || '';
    const requestedMap = query.get('map') || '';
    const requestedClass = query.get('class') || '';
    const replayImportToken = query.get('replayImport') || '';
    const compareSlot = query.get('compareSlot') || '';
    const compareSlug = query.get('compareSlug') || '';
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      selectedMode.value = startingGear.value.modes.some(({ id }) => id === requestedMode)
        ? requestedMode : saved?.mode || '';
      selectedMap.value = startingGear.value.maps.some(({ id }) => id === requestedMap)
        ? requestedMap : saved?.map || '';
      selectedClass.value = requestedClass || saved?.role || '';
      activePreset.value = saved?.preset || '';
      loadoutName.value = saved?.name || '';
      const original = !saved?.sourceVersion && startingGear.value.presets.find(({ id }) => id === activePreset.value)?.equipment;
      for (const { id, fits, gameSlot } of slots) {
        const entry = saved?.draft?.[id];
        if (entry?.name) {
          draft.value[id] = restoreStartingSources(entry, original?.[gameSlot || fits]);
        } else {
          const item = bySlug.value.get(saved?.selected?.[id]);
          if (!item) continue;
          const packed = saved?.packed?.[id];
          const children = Array.isArray(packed) ? packed.flatMap((slug) => {
            const packedItem = bySlug.value.get(slug);
            return packedItem ? [{ slug, name: packedItem.name, kind: 'With' }] : [];
          }) : undefined;
          draft.value[id] = { slug: item.slug, name: item.name, children };
        }
      }
      started.value = Boolean(saved?.started || Object.keys(draft.value).length);
    } catch {
      // An empty draft is available when saved data cannot be read.
    }
    if (requestedClass && selectedMode.value && chosenPreset.value?.id === requestedClass) applyPreset();
    if (replayImportToken) {
      const importKey = `gruntzmapper-replay-loadout:${replayImportToken}`;
      try {
        const captured = JSON.parse(localStorage.getItem(importKey) || 'null');
        if (captured?.token === replayImportToken && captured.player?.loadoutId === requestedClass) {
          applyCapturedInventory(captured.player);
        }
      } catch { /* Keep the class preset if the temporary capture snapshot cannot be read. */ }
      localStorage.removeItem(importKey);
      query.delete('replayImport');
      const cleanUrl = new URL(window.location.href);
      cleanUrl.search = query.toString();
      window.history.replaceState(window.history.state, '', cleanUrl);
    }
    await loadSharedDocument();
    if (compareSlot && compareSlug) {
      const item = bySlug.value.get(compareSlug);
      if (item && assignSlotItem(compareSlot, item)) {
        try { localStorage.setItem(storageKey, JSON.stringify(readDraftState())); } catch { /* Keep the selected item for this visit. */ }
      }
      query.delete('compareSlot');
      query.delete('compareSlug');
      const cleanUrl = new URL(window.location.href);
      cleanUrl.search = query.toString();
      window.history.replaceState(window.history.state, '', cleanUrl);
    }
    lastSnapshot = JSON.stringify(readDraftState());
    ready.value = Array.isArray(catalog.value);
    window.addEventListener('hashchange', loadSharedDocument);
  } catch {
    ready.value = false;
  } finally {
    loading.value = false;
  }
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', keyboardHistory);
  window.removeEventListener('hashchange', loadSharedDocument);
});
</script>

<style scoped>
.loadout-page { width:min(100%, 1120px); margin-inline:auto; }
.loadout-heading { display:flex; flex-wrap:wrap; align-items:end; justify-content:space-between; gap:var(--space-3); margin-bottom:var(--space-4); }
.loadout-heading h1 { margin:0 0 var(--space-2); font-size:clamp(26px,5vw,40px); line-height:1.1; }
.loadout-heading p { margin:0; color:var(--color-text-soft); }
.loadout-count { font-size:.875rem; font-variant-numeric:tabular-nums; }
.loadout-tools { display:flex; flex-wrap:wrap; align-items:center; gap:var(--space-2); margin-bottom:var(--space-4); }
.loadout-tools .q-field { flex:1 1 220px; }
.loadout-tools .q-btn { min-height:var(--height-control-action); }
.loadout-dialog { background:var(--color-surface-dialog); }
.loadout-dialog { width:min(100%, 620px); }
.loadout-dialog h2 { margin:0 0 var(--space-3); font-size:1.125rem; line-height:1.3; }
.loadout-starting-gear { padding:var(--space-4); margin-bottom:var(--space-4); border:1px solid var(--color-border-section); border-radius:var(--radius-panel); background:var(--color-surface-panel); }
.loadout-starting-gear h2 { margin:0 0 var(--space-3); font-size:1.125rem; line-height:1.3; }
.loadout-starting-fields { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:var(--space-3); }
.loadout-starting-fields label { display:grid; gap:var(--space-1); color:var(--color-text-soft); font-size:.875rem; }
.loadout-starting-fields select { width:100%; min-height:var(--height-control-action); padding-inline:var(--space-2); border:1px solid var(--color-border-control); border-radius:var(--radius-control); color:var(--color-text-primary); background:var(--color-surface-control); color-scheme:dark; font:inherit; }
.loadout-starting-actions { display:flex; flex-wrap:wrap; align-items:center; gap:var(--space-2); margin-top:var(--space-3); }
.loadout-starting-actions p { margin:0; color:var(--color-text-soft); }
.loadout-groups { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); align-items:start; gap:var(--space-4); }
.loadout-group { border:1px solid var(--color-border-section); border-radius:var(--radius-panel); background:var(--color-surface-panel); overflow:hidden; }
.loadout-group h2,.loadout-picker h2 { margin:0; font-size:1.125rem; line-height:1.3; }
.loadout-group h2 { display:flex; align-items:center; gap:var(--space-2); padding:var(--space-3) var(--space-4); border-bottom:1px solid var(--color-border-subtle); }
.loadout-group h2 .q-icon { color:var(--color-positive-outline); }
.loadout-slots,.loadout-packed { list-style:none; padding:0; margin:0; }
.loadout-slot { border-bottom:1px solid var(--color-border-subtle); }
.loadout-slot:last-child { border-bottom:0; }
.loadout-slot-heading { display:flex; align-items:flex-start; }
.loadout-slot-remove { flex:none; width:var(--height-control-dense); min-width:var(--height-control-dense); height:var(--height-control-dense); min-height:var(--height-control-dense); margin:var(--space-2) var(--space-2) 0 0; color:var(--color-text-soft); }
.loadout-slot-button { display:flex; flex:1; align-items:flex-start; justify-content:space-between; gap:var(--space-3); min-width:0; min-height:var(--height-toolbar); padding:var(--space-2) var(--space-1) var(--space-2) var(--space-4); border:0; text-align:left; color:var(--color-text-muted); background:transparent; cursor:pointer; }
.loadout-slot-edit { display:grid; flex:none; place-items:center; width:var(--height-control-dense); height:var(--height-control-dense); }
.loadout-slot-edit .q-icon,.loadout-slot-remove :deep(.q-icon) { font-size:1.25rem; }
.loadout-slot-button:hover,.loadout-option:hover { background:var(--color-surface-control); }
.loadout-slot-button:focus-visible,.loadout-packing-heading button:focus-visible { outline:2px solid var(--color-positive-outline); outline-offset:-2px; }
.loadout-slot-button.is-equipped { color:var(--color-positive-outline); }
.slot-label { display:block; color:var(--color-text-soft); font-size:.8125rem; }
.loadout-slot-button strong { display:block; font-size:.9375rem; font-weight:650; overflow-wrap:anywhere; }
.loadout-slot-details { padding:0 var(--space-4) var(--space-2); font-size:.8125rem; }
.loadout-slot-source { display:flex; flex-wrap:wrap; align-items:center; gap:var(--space-1) var(--space-2); }
.gear-moved-note { display:block; color:var(--color-text-soft); }
.loadout-slot-details :deep(a) { color:var(--loadout-source-color, var(--color-positive-outline)); text-underline-offset:.16em; overflow-wrap:anywhere; }
.loadout-packing-heading { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:var(--space-1) var(--space-2); }
.loadout-packing-heading { margin-top:var(--space-1); color:var(--color-text-soft); }
.loadout-packing-heading button { min-height:var(--height-control-dense); padding-inline:var(--space-2); border:0; border-radius:var(--radius-control); cursor:pointer; color:var(--color-positive-outline); background:var(--color-surface-control); }
.loadout-packing-heading button:disabled { opacity:.45; cursor:default; }
.loadout-packed > li { padding:var(--space-1) 0; border-top:1px solid var(--color-border-subtle); overflow-wrap:anywhere; }
.loadout-picker { width:min(100%, 540px); color:var(--color-text-primary); background:var(--color-surface-dialog); }
.loadout-move-dialog { max-height:min(82vh,720px); overflow:auto; }
.loadout-move-dialog p { margin:0; color:var(--color-text-soft); }
.loadout-move-destinations { max-height:min(52vh,440px); overflow:auto; }
.loadout-move-destinations :deep(.q-item) { min-height:var(--height-toolbar); margin:var(--space-1) var(--space-2); border:1px solid var(--color-border-control); border-radius:var(--radius-control); color:var(--color-text-primary); background:var(--color-surface-control); }
.loadout-move-destinations :deep(.q-item__label) { color:var(--color-text-primary); }
.loadout-move-destinations :deep(.q-item__label--caption) { color:var(--color-text-soft); }
.loadout-move-destinations :deep(.q-item:hover),.loadout-move-destinations :deep(.q-item:focus-visible) { border-color:var(--color-positive-outline); background:var(--color-surface-card); }
.loadout-move-destinations :deep(.q-item:focus-visible) { outline:2px solid var(--color-positive-outline); outline-offset:1px; }
.loadout-recipe-filter { margin-top:var(--space-2); }
.loadout-picker-heading { display:flex; justify-content:space-between; align-items:center; gap:var(--space-2); }
.loadout-picker-body { padding-top:0; }
.loadout-results { max-height:min(52vh,440px); margin-top:var(--space-2); }
.loadout-option { width:100%; min-height:var(--height-toolbar); border:0; border-bottom:1px solid var(--color-border-subtle); color:inherit; text-align:left; background:transparent; }
.loadout-option :deep(.q-item__label--caption) { overflow-wrap:anywhere; }
@media (max-width: 760px) { .loadout-groups,.loadout-starting-fields { grid-template-columns:minmax(0,1fr); } }
</style>
