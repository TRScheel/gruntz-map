<template>
  <main class="classes-guide">
    <header class="classes-hero">
      <p class="eyebrow">Supply Planning</p>
      <h1>Classes</h1>
      <p>Explore each Gruntz role’s starting kit and traits. Loadouts and trait effects are read from the game definitions.</p>
    </header>

    <div class="classes-toolbar">
      <label class="classes-field">
        <span>Game mode</span>
        <select v-model="modeId">
          <option value="">All modes</option>
          <option v-for="mode in data.modes" :key="mode.id" :value="mode.id">{{ mode.name }}</option>
        </select>
      </label>
      <label class="classes-field">
        <span>Map</span>
        <select v-model="mapId">
          <option value="">All maps</option>
          <option v-for="map in data.maps" :key="map.id" :value="map.id">{{ map.name }}</option>
        </select>
      </label>
      <label class="classes-field classes-search">
        <span>Find a class</span>
        <input v-model.trim="search" type="search" placeholder="Search names, traits, or gear" />
      </label>
    </div>

    <p v-if="loading" class="classes-message" role="status">Loading class data…</p>
    <p v-else-if="error" class="classes-message classes-error" role="alert">{{ error }}</p>
    <template v-else>
      <nav class="branch-tabs" aria-label="Class branches">
        <button v-for="branch in branches" :key="branch" type="button" :class="{ active: branch === branchId }" @click="branchId = branch">
          {{ branch }} <span>{{ classesByBranch(branch).length }}</span>
        </button>
      </nav>

      <div class="classes-layout">
        <nav class="class-list" aria-label="Classes">
          <button v-for="item in visibleClasses" :key="item.key" type="button" :class="{ active: selectedId === item.key }" @click="selectedId = item.key">
            <span>{{ item.name }}</span>
            <small>{{ item.variants[0].traits.map(({ name }) => name).join(' · ') || item.branch }}</small>
          </button>
          <p v-if="!visibleClasses.length" class="empty-state">No classes match these filters.</p>
        </nav>

        <article v-if="selectedClass" class="class-detail">
          <header class="class-heading">
            <div>
              <p class="eyebrow">{{ selectedClass.branch }} <span aria-hidden="true">·</span> {{ selectedClass.id }}</p>
              <h2>{{ selectedClass.name }}</h2>
            </div>
            <a v-if="selectedClass.preset" class="builder-link" :href="builderHref">Open in Loadout Builder <q-icon name="open_in_new" aria-hidden="true" /></a>
            <span v-else class="builder-note">Choose a mode and map to open this kit</span>
          </header>

          <div class="class-columns">
            <section class="detail-panel" aria-labelledby="gear-title">
              <div class="section-heading">
                <h3 id="gear-title">Starting gear</h3>
                <span>{{ gearCount }} slots</span>
              </div>
              <p class="section-intro">The selected class’s kit for the chosen game mode and map, including packed items and weapon attachments.</p>
              <p v-if="!modeId || !mapId" class="classes-message">Choose a game mode and map above to see the matching class loadout.</p>
              <div v-else-if="!selectedClass.preset" class="classes-message">This class has no starting loadout for the selected mode and map.</div>
              <div v-else-if="gearRows.length" class="gear-list">
                <div v-for="row in gearRows" :key="row.key" class="gear-row" :style="{ '--depth': row.depth }">
                  <span class="gear-marker" aria-hidden="true">{{ row.depth ? '↳' : '•' }}</span>
                  <span v-if="row.slot" class="gear-slot">{{ row.slot }}</span>
                  <span class="gear-name">{{ row.name }}<small v-if="row.kind">{{ kindLabel(row.kind) }}</small></span>
                  <span v-if="row.rounds !== undefined" class="gear-amount">{{ row.rounds }} rounds</span>
                </div>
              </div>
              <p v-else-if="modeId && mapId" class="empty-state">No starting equipment is defined for this class.</p>
              <p class="data-note">The game may randomize the contents of some containers; those are marked in the game definitions and may vary in play.</p>
            </section>

            <section class="detail-panel traits-panel" aria-labelledby="traits-title">
              <div class="section-heading">
                <h3 id="traits-title">Traits</h3>
                <span>{{ selectedClass.traits.length }}</span>
              </div>
              <p class="section-intro">Trait descriptions and modifiers from the game’s trait definitions.</p>
              <div v-if="selectedClass.traits.length" class="trait-list">
                <article v-for="trait in selectedClass.traits" :key="trait.id" class="trait-card" :class="`polarity-${trait.polarity.toLowerCase()}`">
                  <div class="trait-title"><h4>{{ trait.name }}</h4><span>{{ trait.polarity }}</span></div>
                  <p v-if="trait.flavor">{{ trait.flavor }}</p>
                  <p v-if="trait.effects.some(({ Kind }) => Kind === 'Deaf')" class="deaf-note">
                    To be heard by someone who is deaf, your text must be ALL CAPS, end with an exclamation mark, or be sent from up close. Any one of these is enough.
                  </p>
                  <ul v-if="trait.effects.length" class="effect-list">
                    <li v-for="(effect, index) in trait.effects" :key="`${trait.id}-${index}`">
                      <span>{{ effectLabel(effect.Kind) }}</span>
                      <strong>{{ effectValue(effect) }}</strong>
                    </li>
                  </ul>
                </article>
              </div>
              <p v-else class="empty-state">No traits are defined for this class.</p>
            </section>
          </div>

          <footer class="class-availability">
            <div><strong>Available modes</strong><span>{{ modeNames(selectedClass.modes) }}</span></div>
            <div><strong>Available maps</strong><span>{{ mapNames(selectedClass.maps) }}</span></div>
          </footer>
        </article>
        <article v-else class="class-detail empty-detail"><h2>Select a class</h2><p>Choose a class to inspect its kit and traits.</p></article>
      </div>
    </template>
  </main>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue';

const data = ref({ modes: [], maps: [], presets: [] });
const loading = ref(true);
const error = ref('');
const modeId = ref('');
const mapId = ref('');
const branchId = ref('');
const selectedId = ref('');
const search = ref('');

const roleGroups = computed(() => {
  const groups = new Map();
  for (const preset of data.value.presets) {
    const key = `${preset.branch}::${preset.name}`;
    if (!groups.has(key)) groups.set(key, { key, name: preset.name, branch: preset.branch, variants: [] });
    groups.get(key).variants.push(preset);
  }
  return [...groups.values()].map((group) => ({
    ...group,
    variants: group.variants.sort((a, b) => Number(a.id.includes('.Anomaly.')) - Number(b.id.includes('.Anomaly.'))),
    modes: [...new Set(group.variants.flatMap(({ modes }) => modes))],
    maps: [...new Set(group.variants.flatMap(({ maps }) => maps))],
  }));
});
const eligibleClasses = computed(() => roleGroups.value.filter((group) => {
  return group.variants.some((preset) => (!modeId.value || preset.modes.includes(modeId.value))
    && (!mapId.value || preset.maps.includes(mapId.value)));
}));
const branches = computed(() => [...new Set(eligibleClasses.value.map(({ branch }) => branch))].sort());
const normalizedSearch = computed(() => search.value.toLocaleLowerCase());
function classesByBranch(branch) {
  return eligibleClasses.value.filter((item) => item.branch === branch);
}
const visibleClasses = computed(() => classesByBranch(branchId.value).filter((item) => {
  if (!normalizedSearch.value) return true;
  const text = [item.name, ...item.variants.flatMap((preset) => [preset.id,
    ...preset.traits.flatMap(({ name, flavor }) => [name, flavor]),
    ...Object.values(preset.equipment).flatMap(flattenGearNames)])].join(' ').toLocaleLowerCase();
  return text.includes(normalizedSearch.value);
}));
const selectedGroup = computed(() => visibleClasses.value.find(({ key }) => key === selectedId.value) || visibleClasses.value[0] || null);
const selectedClass = computed(() => {
  if (!selectedGroup.value) return null;
  const variants = selectedGroup.value?.variants || [];
  const preset = modeId.value && mapId.value
    ? variants.find((item) => item.modes.includes(modeId.value) && item.maps.includes(mapId.value))
    : undefined;
  return { ...selectedGroup.value, ...(preset || selectedGroup.value?.variants[0] || {}), preset };
});
const builderHref = computed(() => selectedClass.value?.preset
  ? `/loadout?mode=${encodeURIComponent(modeId.value)}&map=${encodeURIComponent(mapId.value)}&class=${encodeURIComponent(selectedClass.value.preset.id)}` : '');
const slotNames = {
  Head: 'Head', Eyes: 'Eyes', Mask: 'Mask', EarLeft: 'Left ear', EarRight: 'Right ear', Uniform: 'Uniform', Suit: 'Outerwear',
  Gloves: 'Gloves', Shoes: 'Footwear', Accessory: 'Accessory', Id: 'ID', Back: 'Back', Belt: 'Belt', SuitStorage: 'Suit storage',
  PocketLeft: 'Left pouch', PocketRight: 'Right pouch', LeftHand: 'Left hand', RightHand: 'Right hand',
};
function flattenGearNames(item) {
  return [item.name, ...(item.children || []).flatMap(flattenGearNames)];
}
const gearRows = computed(() => {
  if (!selectedClass.value?.preset) return [];
  const rows = [];
  function visit(item, depth, slot, key) {
    rows.push({ key, name: item.name || item.slug || 'Unknown item', kind: item.kind, rounds: item.rounds, depth, slot });
    (item.children || []).forEach((child, index) => visit(child, depth + 1, '', `${key}-${index}`));
  }
  Object.entries(selectedClass.value.equipment).forEach(([slot, item]) => visit(item, 0, slotNames[slot] || slot, slot));
  return rows;
});
const gearCount = computed(() => selectedClass.value?.preset ? Object.keys(selectedClass.value.equipment || {}).length : '—');
function modeNames(ids) {
  const names = ids.map((id) => data.value.modes.find((mode) => mode.id === id)?.name || id);
  return names.length ? names.join(', ') : 'Not listed';
}
function mapNames(ids) {
  const names = ids.map((id) => data.value.maps.find((map) => map.id === id)?.name || id);
  return names.length ? names.join(', ') : 'Not listed';
}
function kindLabel(kind) {
  return ({ With: 'packed inside', Attach: 'attachment', Load: 'loaded', Cell: 'cell' })[kind] || kind;
}
function effectLabel(value = '') {
  return value.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (letter) => letter.toUpperCase());
}
function effectValue(effect) {
  if (effect.Percent !== undefined) return `${effect.Percent}%`;
  if (effect.Flat !== undefined) return `+${effect.Flat}`;
  return 'Granted';
}

watch(branches, (items) => {
  if (!items.includes(branchId.value)) branchId.value = items[0] || '';
}, { immediate: true });
watch(visibleClasses, (items) => {
  if (!items.some(({ key }) => key === selectedId.value)) selectedId.value = items[0]?.key || '';
}, { immediate: true });

onMounted(async () => {
  try {
    const response = await fetch('/api/loadout-presets.json');
    if (!response.ok) throw new Error(`Class data request failed (${response.status}).`);
    data.value = await response.json();
  } catch (caught) {
    error.value = `${caught.message} Check that the local game data API is available.`;
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped>
.classes-guide { max-width: 1260px; margin: 0 auto; color: var(--color-text-primary); }
.classes-hero { margin-bottom: 22px; }
.classes-hero h1 { margin: 0 0 8px; font-size: clamp(2rem, 5vw, 3rem); }
.classes-hero > p:last-child { max-width: 720px; margin: 0; color: var(--color-text-secondary); }
.eyebrow { margin: 0 0 5px; color: var(--color-positive-outline); font-size: .78rem; font-weight: 750; letter-spacing: .09em; text-transform: uppercase; }
.classes-toolbar { display: grid; grid-template-columns: minmax(160px, .7fr) minmax(160px, .7fr) minmax(220px, 1.4fr); gap: 12px; margin-bottom: 14px; }
.classes-field { display: grid; gap: 5px; font-size: .84rem; font-weight: 650; }
.classes-field select, .classes-field input { width: 100%; min-width: 0; height: 40px; padding: 0 10px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-control); background: var(--color-surface-panel); color: var(--color-text-primary); }
.branch-tabs { display: flex; gap: 7px; margin: 0 0 14px; overflow-x: auto; }
.branch-tabs button, .class-list button { border: 1px solid var(--color-border-divider); border-radius: var(--radius-control); background: var(--color-surface-panel); color: var(--color-text-primary); cursor: pointer; }
.branch-tabs button { flex: 0 0 auto; padding: 8px 12px; font-weight: 650; }
.branch-tabs button span { margin-left: 5px; color: var(--color-text-secondary); font-size: .82em; }
.branch-tabs button.active, .class-list button.active { border-color: var(--color-positive-outline); background: #203829; }
.classes-layout { display: grid; grid-template-columns: minmax(210px, 280px) minmax(0, 1fr); gap: 14px; align-items: stretch; }
.class-list { display: flex; flex-direction: column; gap: 6px; max-height: min(74vh, 850px); overflow: auto; padding: 10px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-card); background: var(--color-surface-panel); }
.class-list button { display: grid; gap: 4px; width: 100%; padding: 9px 10px; text-align: left; }
.class-list button > span { font-weight: 700; }
.class-list button small { overflow: hidden; color: var(--color-text-secondary); text-overflow: ellipsis; white-space: nowrap; }
.class-detail { min-width: 0; padding: 18px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-card); background: var(--color-surface-panel); }
.class-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
.class-heading h2 { margin: 0; font-size: clamp(1.5rem, 3vw, 2rem); }
.builder-link { display: inline-flex; align-items: center; gap: 6px; flex: 0 0 auto; padding: 8px 10px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-control); color: var(--color-positive-outline); text-decoration: none; }
.builder-link:hover { background: #203829; }
.builder-note { color: var(--color-text-secondary); font-size: .83rem; }
.class-columns { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, .95fr); gap: 12px; align-items: start; }
.detail-panel { min-width: 0; padding: 14px; border: 1px solid var(--color-border-divider); border-radius: var(--radius-control); }
.section-heading, .trait-title { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
.section-heading h3 { margin: 0; font-size: 1.1rem; }
.section-heading > span { color: var(--color-text-secondary); font-size: .84rem; }
.section-intro, .data-note { color: var(--color-text-secondary); font-size: .88rem; line-height: 1.45; }
.gear-list { display: grid; gap: 3px; }
.gear-row { display: grid; grid-template-columns: 18px auto minmax(0, 1fr) auto; gap: 7px; align-items: center; padding: 6px 5px; padding-left: calc(5px + var(--depth) * 15px); border-bottom: 1px solid color-mix(in srgb, var(--color-border-divider), transparent 35%); }
.gear-marker { color: var(--color-positive-outline); }
.gear-slot { color: var(--color-text-secondary); font-size: .8rem; white-space: nowrap; }
.gear-name { min-width: 0; overflow-wrap: anywhere; font-weight: 620; }
.gear-name small { display: block; color: var(--color-text-secondary); font-size: .77rem; font-weight: 400; }
.gear-amount { color: var(--color-text-secondary); font-size: .82rem; white-space: nowrap; }
.data-note { margin: 12px 0 0; font-size: .8rem; }
.trait-list { display: grid; gap: 9px; }
.trait-card { padding: 10px; border: 1px solid var(--color-border-divider); border-left: 3px solid var(--color-positive-outline); border-radius: var(--radius-control); }
.trait-card.polarity-bad { border-left-color: #d88477; }
.trait-card.polarity-neutral { border-left-color: #b3a968; }
.trait-title h4 { margin: 0; font-size: 1rem; }
.trait-title span { color: var(--color-text-secondary); font-size: .75rem; text-transform: uppercase; }
.trait-card > p { margin: 6px 0 8px; color: var(--color-text-secondary); font-size: .87rem; line-height: 1.4; }
.trait-card > .deaf-note { padding: 8px; border-radius: var(--radius-control); background: #263b2c; color: var(--color-text-primary); }
.effect-list { display: grid; gap: 3px; margin: 0; padding: 0; list-style: none; }
.effect-list li { display: flex; justify-content: space-between; gap: 10px; padding-top: 4px; border-top: 1px solid color-mix(in srgb, var(--color-border-divider), transparent 25%); font-size: .82rem; }
.effect-list strong { white-space: nowrap; }
.class-availability { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 12px; padding: 12px; border-radius: var(--radius-control); background: #1b2920; }
.class-availability div { display: grid; gap: 4px; }
.class-availability strong { font-size: .82rem; }
.class-availability span { color: var(--color-text-secondary); font-size: .87rem; }
.classes-message, .empty-state { padding: 12px; color: var(--color-text-secondary); }
.classes-error { color: #ff9b90; }
.empty-detail { align-self: stretch; }
@media (max-width: 820px) { .classes-layout { grid-template-columns: minmax(0, 1fr); } .class-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); max-height: 300px; } }
@media (max-width: 640px) { .classes-toolbar, .class-columns, .class-availability { grid-template-columns: minmax(0, 1fr); } .class-heading { flex-direction: column; } .builder-link { align-self: flex-start; } .gear-row { grid-template-columns: 18px minmax(0, 1fr) auto; } .gear-slot { grid-column: 2 / -1; grid-row: 1; } .gear-name { grid-column: 2 / -1; grid-row: 2; } .gear-amount { grid-column: 3; grid-row: 2; } }
</style>
