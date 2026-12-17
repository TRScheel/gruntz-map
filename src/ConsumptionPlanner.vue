<template>
  <main class="consumption-planner">
    <header class="planner-heading">
      <div>
        <p class="eyebrow">Chemistry</p>
        <h1>Consumption Planner</h1>
        <p>Schedule your saved recipe products, food, and drinks to see when their effects are active.</p>
      </div>
    </header>

    <q-banner rounded class="planner-intro">
      Add everything used at the same time to one entry. Add another time entry for later doses. Swallowed items share the game's 10-second absorption timer; injections start immediately.
    </q-banner>

    <div v-if="loading" class="planner-state" role="status"><q-spinner-dots size="24px" /> Loading food and reagent data…</div>
    <q-banner v-else-if="error" rounded class="planner-error" role="alert">{{ error }}</q-banner>
    <template v-else>
      <section class="planner-schedule" aria-labelledby="schedule-title">
        <div class="section-heading">
          <div><h2 id="schedule-title">Your schedule</h2><p>Time is measured in game minutes from the start of your plan.</p></div>
          <q-btn unelevated no-caps color="positive" icon="add" label="Add time" @click="addEvent" />
        </div>

        <article v-for="(event, eventIndex) in events" :key="event.id" class="time-entry">
          <header class="time-entry-heading">
            <h3>Time {{ eventIndex + 1 }}</h3>
            <div class="time-entry-controls">
              <q-input v-model.number="event.minutes" outlined dense dark type="number" min="0" step="0.5" suffix="min" :aria-label="`Time for entry ${eventIndex + 1}`" />
              <q-btn v-if="events.length > 1" flat round dense icon="delete_outline" :aria-label="`Remove time entry ${eventIndex + 1}`" @click="removeEvent(event.id)" />
            </div>
          </header>

          <div class="dose-add-row">
            <q-select v-model="event.candidate" outlined dense dark clearable use-input emit-value map-options input-debounce="0"
              :options="event.filteredOptions ?? options" option-label="label" option-value="key"
              label="Consumable or saved recipe output" aria-label="Choose a game consumable, food, drink, or saved recipe output"
              @filter="(value, update) => filterOptions(event, value, update)">
              <template #no-option><q-item><q-item-section class="no-match">No matching consumables.</q-item-section></q-item></template>
            </q-select>
            <q-btn unelevated no-caps color="positive" icon="add" label="Add" :disable="!event.candidate" @click="addDose(event)" />
          </div>

          <ul v-if="event.doses.length" class="planned-doses">
            <li v-for="dose in event.doses" :key="dose.id" class="planned-dose">
              <div class="dose-name"><strong>{{ itemFor(dose.itemKey)?.name }}</strong><small>{{ itemDetails(dose.itemKey) }}</small></div>
              <q-input v-model.number="dose.count" outlined dense dark type="number" min="1" :max="itemFor(dose.itemKey)?.quantity || 20" :label="itemFor(dose.itemKey)?.unit || 'Count'" />
              <q-select v-if="itemFor(dose.itemKey)?.kind === 'recipe'" v-model="dose.route" outlined dense dark emit-value map-options
                :options="routeOptions" label="Use by" />
              <span v-else class="route-label">{{ itemFor(dose.itemKey)?.route === 'injection' ? 'Injected' : 'Swallowed' }}</span>
              <q-btn flat round dense icon="remove_circle_outline" :aria-label="`Remove ${itemFor(dose.itemKey)?.name || 'item'} from time entry`" @click="removeDose(event, dose.id)" />
            </li>
          </ul>
          <p v-else class="empty-entry">Nothing added at this time yet.</p>
        </article>
      </section>

      <section class="planner-timeline" aria-labelledby="timeline-title">
        <div class="section-heading">
          <div>
            <h2 id="timeline-title">Estimated active effects</h2>
            <p>Reagent activity is shown across {{ formatPlanTime(timeline.duration) }}. Each row shows when that substance remains in your bloodstream.</p>
          </div>
          <q-btn flat no-caps icon="refresh" label="Refresh saved recipes" @click="refreshRecipes" />
        </div>

        <div v-if="!timeline.tracks.length" class="empty-timeline">Add a game consumable, food, drink, or saved recipe output to see its effect timeline.</div>
        <div v-else class="timeline-scroll" tabindex="0" aria-label="Scrollable active effect timeline">
          <div class="timeline-layout">
            <div class="timeline-row timeline-axis">
              <div class="timeline-label">Active substance or meal effect</div>
              <div class="timeline-plot">
                <span v-for="tick in ticks" :key="tick" class="axis-tick" :style="positionStyle(tick)">{{ formatPlanTime(tick) }}</span>
                <i v-for="marker in markers" :key="marker.id" class="intake-marker" :style="positionStyle(marker.time)" :title="`Consumed at ${formatPlanTime(marker.time)}`" />
              </div>
            </div>
            <div v-for="track in timeline.tracks" :key="track.id" class="timeline-row">
              <div class="timeline-label" :class="`tone-${track.tone}`">
                <strong>{{ track.name }}</strong>
                <small>{{ track.description || (track.kind === 'food' ? 'Meal bonus' : 'Active reagent effects') }}</small>
              </div>
              <div class="timeline-plot">
                <i v-for="marker in markers" :key="marker.id" class="intake-marker" :style="positionStyle(marker.time)" aria-hidden="true" />
                <span v-for="(segment, index) in track.segments" :key="index" class="active-segment" :class="`segment-${track.tone}`"
                  :style="segmentStyle(segment)" :title="`${track.name}: ${formatPlanTime(segment.start)}–${formatPlanTime(segment.end)}`" />
              </div>
            </div>
          </div>
        </div>
        <p v-if="timeline.tracks.length" class="timeline-note">Each metabolism cycle is {{ timeline.cycleSeconds }} seconds. The estimate assumes planned doses are absorbed and does not simulate current chemical levels, injury state, overdose limits, or blood and stomach capacity. Some effects have additional conditions.</p>
      </section>
      <section class="needs-section" aria-labelledby="needs-title">
        <div class="needs-heading">
          <div><h2 id="needs-title">Hunger and hydration</h2><p>Estimate how scheduled food and drink change your character’s needs.</p></div>
          <q-toggle v-model="showNeeds" dark color="positive" label="Show needs timeline" />
        </div>
        <template v-if="showNeeds">
          <div class="needs-controls">
            <q-input v-model.number="startingHunger" outlined dense dark type="number" min="0" :max="needsRules.hungerMax" label="Starting hunger" suffix="points" />
            <q-input v-model.number="startingHydration" outlined dense dark type="number" min="0" :max="needsRules.hydrationMax" label="Starting hydration" suffix="points" />
            <p>Fresh characters start at {{ needsRules.startHunger }} hunger and {{ needsRules.startHydration }} hydration points.</p>
          </div>
          <div class="needs-chart" aria-label="Estimated hunger and hydration over the schedule">
            <div class="needs-axis"><span>0</span><span>{{ formatPlanTime(timeline.duration) }}</span></div>
            <svg class="needs-plot" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <polyline v-for="series in needsTimeline" :key="series.key" :class="`needs-line-${series.key}`" :points="series.line" />
            </svg>
            <div v-for="series in needsTimeline" :key="series.key" class="needs-series">
              <div class="needs-series-heading"><strong>{{ series.label }}</strong><span>{{ series.current }} / {{ series.max }} points at end</span></div>
              <div class="needs-track"><span class="needs-fill" :class="`needs-${series.key}`" :style="{ width: `${series.percent}%` }" /></div>
            </div>
            <p class="timeline-note">Needs decrease over time and recover while nutritious or hydrating reagents are metabolized.</p>
          </div>
        </template>
      </section>
    </template>
  </main>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { readLoadoutRecipeOutputs } from './loadout-recipe-output.js';
import { buildConsumptionTimeline, foodConsumptionOptions, gameConsumptionOptions, formatPlanTime, recipeConsumptionOptions, timelineTicks } from './consumption-planner.js';

let nextId = 0;
const newEvent = (minutes = 0) => ({ id: ++nextId, minutes, candidate: null, filteredOptions: null, doses: [] });
const events = ref([newEvent()]);
const foods = ref([]);
const reagents = ref([]);
const builtInItems = ref([]);
const savedOutputs = ref([]);
const showNeeds = ref(false);
const needsRules = ref({ startHunger: 450, startHydration: 500, hungerMax: 550, hydrationMax: 600 });
const startingHunger = ref(450);
const startingHydration = ref(500);
const loading = ref(true);
const error = ref('');
const routeOptions = [
  { label: 'Swallow', value: 'oral' },
  { label: 'Inject', value: 'injection' },
];
const options = computed(() => [
  ...gameConsumptionOptions(builtInItems.value, foods.value),
  ...recipeConsumptionOptions(savedOutputs.value),
  ...foodConsumptionOptions(foods.value),
]);
const itemIndex = computed(() => new Map(options.value.map((item) => [item.key, item])));
const timeline = computed(() => buildConsumptionTimeline(events.value, options.value, reagents.value, {
  ...needsRules.value,
  startHunger: Number(startingHunger.value) || 0,
  startHydration: Number(startingHydration.value) || 0,
}));
const needsTimeline = computed(() => timeline.value.needs.map((series) => ({
  ...series,
  percent: series.current / series.max * 100,
  line: series.points.map(({ time, value }) => `${time / timeline.value.duration * 100},${100 - value / series.max * 100}`).join(' '),
})));
const ticks = computed(() => timelineTicks(timeline.value.duration));
const markers = computed(() => events.value.filter(({ doses }) => doses.length).map((event) => ({
  id: event.id,
  time: Math.max(0, Number(event.minutes) || 0) * 60,
})));

function itemFor(key) { return itemIndex.value.get(key); }
function itemDetails(key) { return itemFor(key)?.contents.join(' · ') || 'No reagent contents listed'; }
function filterOptions(event, value, update) {
  const query = String(value || '').trim().toLocaleLowerCase();
  update(() => {
    event.filteredOptions = query
      ? options.value.filter((item) => `${item.label} ${item.name} ${item.contents.join(' ')}`.toLocaleLowerCase().includes(query))
      : null;
  });
}
function addEvent() {
  const latest = Math.max(0, ...events.value.map(({ minutes }) => Number(minutes) || 0));
  events.value.push(newEvent(latest + 1));
}
function removeEvent(id) { events.value = events.value.filter((event) => event.id !== id); }
function addDose(event) {
  const item = itemFor(event.candidate);
  if (!item) return;
  event.doses.push({ id: ++nextId, itemKey: item.key, count: 1, route: item.route });
  event.candidate = null;
}
function removeDose(event, id) { event.doses = event.doses.filter((dose) => dose.id !== id); }
function refreshRecipes() {
  try {
    savedOutputs.value = readLoadoutRecipeOutputs(null);
  } catch {
    savedOutputs.value = [];
  }
}
function positionStyle(time) { return { left: `${Math.min(100, Math.max(0, time / timeline.value.duration * 100))}%` }; }
function segmentStyle(segment) {
  const left = Math.min(100, Math.max(0, segment.start / timeline.value.duration * 100));
  const right = Math.min(100, Math.max(left, segment.end / timeline.value.duration * 100));
  return { left: `${left}%`, width: `${Math.max(0.25, right - left)}%` };
}

onMounted(async () => {
  refreshRecipes();
  try {
    const [foodResponse, medicalResponse] = await Promise.all([
      fetch('/api/food-guide.json'),
      fetch('/api/medical-inventory.json'),
    ]);
    if (!foodResponse.ok || !medicalResponse.ok) throw new Error('Food or reagent game data could not be loaded.');
    const [foodData, medicalData] = await Promise.all([foodResponse.json(), medicalResponse.json()]);
    foods.value = foodData.foods || [];
    reagents.value = medicalData.reagentCatalog || [];
    builtInItems.value = medicalData.consumptionItems || [];
    if (medicalData.needs) {
      needsRules.value = medicalData.needs;
      startingHunger.value = medicalData.needs.startHunger;
      startingHydration.value = medicalData.needs.startHydration;
    }
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Food and reagent game data could not be loaded.';
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped>
.consumption-planner { width:min(100%, 1100px); margin-inline:auto; }
.planner-heading,.section-heading,.time-entry-heading,.time-entry-controls,.dose-add-row,.planned-dose { display:flex; align-items:center; gap:var(--space-2); }
.planner-heading,.section-heading,.time-entry-heading { justify-content:space-between; }
.planner-heading { align-items:flex-start; margin-bottom:var(--space-3); }
.planner-heading h1 { margin:0; }
.consumption-planner .planner-heading h1 { font-size:clamp(1.7rem,3.5vw,2.15rem); line-height:1.1; }
.planner-heading p:not(.eyebrow) { margin:var(--space-1) 0 0; color:var(--color-text-soft); }
.eyebrow { margin:0 0 var(--space-1); color:var(--color-positive-outline); font-size:.85rem; font-weight:700; }
.planner-intro { margin-bottom:var(--space-3); border:1px solid var(--color-border-divider); background:var(--color-surface-card); color:var(--color-text-soft); }
.planner-state,.empty-timeline { display:flex; align-items:center; gap:var(--space-2); padding:var(--space-3); color:var(--color-text-soft); }
.planner-error { border:1px solid var(--color-border-divider); border-inline-start:3px solid #ffb68c; background:var(--color-surface-card); color:var(--color-text-primary); }
.planner-schedule,.planner-timeline { display:grid; gap:var(--space-2); }
.planner-schedule { margin-bottom:var(--space-4); }
.section-heading { align-items:flex-end; margin-bottom:var(--space-1); }
.section-heading h2 { margin:0; font-size:1.25rem; }
.section-heading p { margin:var(--space-1) 0 0; color:var(--color-text-soft); }
.time-entry { display:grid; gap:var(--space-2); padding:var(--space-2); border:1px solid var(--color-border-divider); border-radius:var(--radius-card); background:var(--color-surface-panel); }
.time-entry-heading h3 { margin:0; font-size:1rem; }
.time-entry-controls { justify-content:flex-end; }
.time-entry-controls :deep(.q-field) { width:145px; }
.dose-add-row { align-items:stretch; }
.dose-add-row :deep(.q-select) { flex:1; min-width:0; }
.no-match { color:var(--color-text-soft); }
.dose-add-row > .q-btn { align-self:stretch; }
.planned-doses { display:grid; gap:var(--space-1); margin:0; padding:0; list-style:none; }
.planned-dose { display:grid; grid-template-columns:minmax(160px,1fr) 125px 150px auto; padding:var(--space-1); border-radius:var(--radius-control); background:var(--color-surface-card); }
.dose-name { min-width:0; display:grid; gap:2px; }
.dose-name strong,.dose-name small { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.dose-name small { color:var(--color-text-soft); font-size:.8rem; }
.route-label { justify-self:center; color:var(--color-text-soft); }
.empty-entry { margin:0; color:var(--color-text-soft); font-size:.9rem; }
.timeline-scroll { max-width:100%; overflow:auto; border:1px solid var(--color-border-divider); border-radius:var(--radius-card); background:var(--color-surface-panel); }
.timeline-layout { min-width:980px; padding:var(--space-1) var(--space-2); }
.timeline-row { display:grid; grid-template-columns:300px minmax(650px,1fr); align-items:stretch; min-height:70px; border-bottom:1px solid var(--color-border-divider); }
.timeline-row:last-child { border-bottom:0; }
.timeline-label { display:grid; align-content:center; gap:3px; min-width:0; padding:var(--space-1) var(--space-2) var(--space-1) 0; }
.timeline-label strong { font-size:.95rem; }
.timeline-label small { color:var(--color-text-soft); font-size:.78rem; line-height:1.3; }
.tone-bad strong { color:var(--color-warning-text, #ffb68c); }
.tone-good strong { color:var(--color-positive-outline); }
.timeline-plot { position:relative; min-height:52px; background-image:linear-gradient(to right, var(--color-border-divider) 1px, transparent 1px); background-size:10% 100%; }
.timeline-axis { min-height:38px; }
.timeline-axis .timeline-label { color:var(--color-text-soft); font-size:.85rem; }
.axis-tick { position:absolute; top:0; transform:translateX(-50%); color:var(--color-text-soft); font-size:.74rem; white-space:nowrap; }
.axis-tick:first-child { transform:none; }
.intake-marker { position:absolute; z-index:1; top:0; bottom:0; width:1px; background:repeating-linear-gradient(to bottom, var(--color-positive-outline) 0 3px, transparent 3px 6px); opacity:.75; }
.active-segment { position:absolute; top:50%; height:18px; min-width:3px; transform:translateY(-50%); border:1px solid transparent; border-radius:999px; }
.segment-good { border-color:var(--color-positive-outline); background:color-mix(in srgb, var(--color-positive-outline) 62%, transparent); }
.segment-bad { border-color:#ffb68c; background:color-mix(in srgb, #ffb68c 58%, transparent); }
.timeline-note { margin:var(--space-1) 0 0; color:var(--color-text-soft); font-size:.84rem; }
.needs-section { display:grid; gap:var(--space-2); margin-top:var(--space-4); }
.needs-heading { display:flex; justify-content:space-between; align-items:center; gap:var(--space-2); }
.needs-heading h2 { margin:0; font-size:1.25rem; }
.needs-heading p,.needs-controls p { margin:var(--space-1) 0 0; color:var(--color-text-soft); }
.needs-controls { display:flex; align-items:flex-end; gap:var(--space-2); flex-wrap:wrap; }
.needs-controls :deep(.q-field) { width:min(100%,220px); }
.needs-controls p { flex:1 1 240px; }
.needs-chart { display:grid; gap:var(--space-2); padding:var(--space-2); border:1px solid var(--color-border-divider); border-radius:var(--radius-card); background:var(--color-surface-panel); }
.needs-axis { display:flex; justify-content:space-between; color:var(--color-text-muted); font-size:.75rem; }
.needs-plot { display:block; width:100%; height:135px; overflow:visible; border-bottom:1px solid var(--color-border-divider); background:repeating-linear-gradient(to bottom, transparent 0 calc(25% - 1px), var(--color-border-divider) calc(25% - 1px) 25%); }
.needs-plot polyline { fill:none; stroke-width:1.5; vector-effect:non-scaling-stroke; }
.needs-line-hunger { stroke:#e5b960; }.needs-line-hydration { stroke:#70bed7; }
.needs-series { display:grid; gap:var(--space-1); }
.needs-series-heading { display:flex; justify-content:space-between; gap:var(--space-2); color:var(--color-text-soft); font-size:.85rem; }
.needs-track { height:12px; overflow:hidden; border-radius:999px; background:var(--color-surface-control); }
.needs-fill { display:block; height:100%; border-radius:inherit; }
.needs-hunger { background:#e5b960; }.needs-hydration { background:#70bed7; }
@media (max-width:700px) {
  .planner-heading { display:grid; }
  .needs-heading { align-items:flex-start; flex-direction:column; }
  .section-heading { align-items:flex-start; }
  .planned-dose { grid-template-columns:minmax(0,1fr) auto auto; }
  .dose-name { grid-column:1 / -1; }
  .planned-dose :deep(.q-select) { min-width:115px; }
}
</style>
