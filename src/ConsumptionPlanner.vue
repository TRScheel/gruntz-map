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
          <div><h2 id="schedule-title">Your schedule</h2><p>Place each consumption in a phase and use that phase’s countdown clock.</p></div>
          <div class="schedule-actions">
            <q-input v-model.number="phaseDurations.prep" outlined dense dark type="number" min="1" max="1440" label="Prep" suffix="min" />
            <q-input v-model.number="phaseDurations.round" outlined dense dark type="number" min="1" max="1440" label="Round" suffix="min" />
            <q-input v-model.number="phaseDurations.evac" outlined dense dark type="number" min="1" max="1440" label="Evac" suffix="min" />
          </div>
        </div>
        <p class="phase-plan-note">{{ formatPlanTime(planDurationSeconds) }} total · Each step uses the countdown shown in its selected phase.</p>

        <article v-for="(event, eventIndex) in events" :key="event.id" class="time-entry">
          <header class="time-entry-heading">
            <div><h3>Consumption {{ eventIndex + 1 }}</h3><small>{{ phaseLabel(event.phase) }} · {{ formatClock(event.clockMinutes) }} on the clock</small></div>
            <div class="time-entry-controls">
              <q-select :model-value="event.phase" outlined dense dark emit-value map-options :options="phaseOptions" label="Phase"
                @update:model-value="changeEventPhase(event, $event)" />
              <q-input :model-value="event.clockMinutes" outlined dense dark type="number" min="0" :max="phaseDuration(event.phase)" step="0.5" suffix="min left" label="Clock" :aria-label="`Clock time for consumption ${eventIndex + 1}`" @update:model-value="changeEventClock(event, $event)" />
              <q-btn v-if="events.length > 1" flat round dense icon="delete_outline" :aria-label="`Remove time entry ${eventIndex + 1}`" @click="removeEvent(event.id)" />
            </div>
          </header>

          <div class="dose-add-row">
            <q-select v-model="event.candidate" outlined dense dark clearable use-input emit-value map-options input-debounce="0"
              :options="selectOptions(event)" option-label="label" option-value="key"
              label="Consumable or saved recipe output" aria-label="Choose a game consumable, food, drink, or saved recipe output"
              @filter="(value, update) => filterOptions(event, value, update)">
              <template #selected-item="scope"><span class="consumable-selected-label" :title="scope.opt.label">{{ scope.opt.label }}</span></template>
              <template #option="scope"><q-item v-bind="scope.itemProps" class="consumable-option"><q-item-section><q-item-label>{{ scope.opt.label }}</q-item-label></q-item-section></q-item></template>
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
          <div v-if="event.doses.length && eventBalance(event.id)" class="event-balance">
            <span v-if="eventBalance(event.id).injectedRequested > 0">Injected into blood: {{ amount(eventBalance(event.id).injected) }} / {{ amount(eventBalance(event.id).injectedRequested) }} U</span>
            <span v-if="eventBalance(event.id).oralRequested > 0">Added to stomach: {{ amount(eventBalance(event.id).oralAdded) }} / {{ amount(eventBalance(event.id).oralRequested) }} U</span>
            <span>After this step: blood {{ amount(eventBalance(event.id).bloodTotal) }} U · {{ amount(eventBalance(event.id).bloodRoom) }} U free</span>
            <span>Stomach {{ amount(eventBalance(event.id).stomachTotal) }} U · {{ amount(eventBalance(event.id).stomachRoom) }} U free</span>
          </div>
        </article>
        <div class="add-time-entry-row">
          <q-btn outline no-caps color="positive" icon="add" label="Add consumption step" @click="addEvent" />
        </div>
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
              <div class="timeline-plot timeline-axis-plot">
                <div class="timeline-phase-axis"><span v-for="phase in phaseAxis.bands" :key="phase.id" :style="{ left: `${phase.left}%`, width: `${phase.width}%` }">{{ phase.label }}</span></div>
                <span v-for="tick in phaseAxis.ticks" :key="tick.key" class="axis-tick" :style="{ left: `${tick.left}%` }">{{ tick.label }}</span>
                <i v-for="phase in phaseAxis.boundaries" :key="phase.id" class="phase-boundary" :style="{ left: `${phase.left}%` }" aria-hidden="true" />
                <i v-for="marker in markers" :key="marker.id" class="intake-marker" :style="positionStyle(marker.time)" :title="`Consumed during ${marker.phase} at ${marker.clock} on the clock`" />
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
                  :style="segmentStyle(segment)" :title="`${track.name}: ${formatTimelineAt(segment.start)}–${formatTimelineAt(segment.end)}`" />
              </div>
            </div>
          </div>
        </div>
        <p v-if="timeline.tracks.length" class="timeline-note">Each metabolism cycle is {{ timeline.cycleSeconds }} seconds. Effect spans assume the full scheduled amount enters the body; the bloodstream chart separately applies body capacity and overdose thresholds. The planner does not simulate reactions, overdose damage, or injury state.</p>
      </section>
      <section class="blood-level-section" aria-labelledby="blood-level-title">
        <div class="needs-heading">
          <div><h2 id="blood-level-title">Bloodstream substances</h2><p>Track each chemical separately and see when it rises above or falls below its overdose thresholds.</p></div>
        </div>
        <p v-if="!bloodGraphs.length" class="empty-timeline">Add a consumable or saved recipe output to see bloodstream levels here.</p>
        <div v-else class="blood-graphs">
          <article v-for="graph in bloodGraphs" :key="graph.id" class="blood-graph-card">
            <header class="blood-graph-heading">
              <h3>{{ graph.name }}</h3>
              <div v-if="graph.thresholds.length" class="blood-thresholds">
                <span v-for="threshold in graph.thresholds" :key="threshold.kind" :class="`threshold-${threshold.kind}`">{{ threshold.label }} above {{ amount(threshold.value) }} U</span>
              </div>
              <span v-else class="no-overdose-threshold">No overdose threshold</span>
              <strong v-if="graph.overdosedAtEnd" class="overdose-end-status">Overdosed at plan end</strong>
            </header>
            <div class="phase-axis blood-phase-axis">
              <span v-for="phase in phaseAxis.bands" :key="phase.id" :style="{ left: `${phase.left}%`, width: `${phase.width}%` }">{{ phase.label }}</span>
            </div>
            <div class="needs-axis blood-time-axis"><span v-for="tick in phaseAxis.ticks" :key="tick.key" :style="{ left: `${tick.left}%` }">{{ tick.label }}</span></div>
            <div class="blood-plot-wrap" :style="{ '--blood-max': `${amount(graph.max)} U` }">
              <div class="blood-plot-range"><span>{{ amount(graph.max) }} U</span><span>0 U</span></div>
              <svg class="blood-plot" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" :aria-label="`${graph.name} bloodstream concentration over the plan`">
                <polyline class="blood-level-line" :points="graph.line" />
                <line v-for="threshold in graph.thresholds" :key="threshold.kind" :class="`blood-threshold-line threshold-${threshold.kind}`" x1="0" :y1="threshold.y" x2="100" :y2="threshold.y" />
              </svg>
              <template v-for="(transition, index) in graph.transitions" :key="`${transition.time}-${transition.threshold}-${transition.active}`">
                <i class="overdose-transition-dot" :class="[`transition-${transition.threshold}`, transition.active ? 'is-start' : 'is-clear']" :style="{ left: `${transition.x}%`, top: `${transition.y}%` }" />
                <span class="overdose-transition-callout" :class="[transition.anchorX, transition.anchorY, `transition-${transition.threshold}`, transition.active ? 'is-start' : 'is-clear']"
                  :style="{ left: `${transition.x}%`, top: `${transition.y}%`, '--callout-stack': `${(index % 3) * 1.25}em` }">
                  {{ transition.label }} · {{ transition.phase }} {{ transition.clock }} · {{ amount(transition.amount) }} U
                </span>
              </template>
              <i v-for="boundary in phaseAxis.boundaries" :key="boundary.id" class="blood-phase-boundary" :style="{ left: `${boundary.left}%` }" />
            </div>
          </article>
        </div>
        <p v-if="bloodGraphs.length" class="timeline-note">The game flags overdose only while a chemical is above its threshold and checks that at each metabolism cycle. The graph marks the cycle when it starts and clears; matching the threshold itself is no longer overdosing.</p>
      </section>
      <section class="needs-section" aria-labelledby="needs-title">
        <div class="needs-heading">
          <div><h2 id="needs-title">Hunger and hydration</h2><p>Estimate how scheduled food and drink change your character’s needs over {{ formatPlanTime(timeline.duration) }}.</p></div>
          <q-toggle v-model="showNeeds" dark color="positive" label="Show needs timeline" />
        </div>
        <template v-if="showNeeds">
          <div class="needs-controls">
            <q-input v-model.number="startingHunger" outlined dense dark type="number" min="0" :max="needsRules.hungerMax" label="Starting hunger" suffix="points" />
            <q-input v-model.number="startingHydration" outlined dense dark type="number" min="0" :max="needsRules.hydrationMax" label="Starting hydration" suffix="points" />
            <p>Fresh characters start at {{ needsRules.startHunger }} hunger and {{ needsRules.startHydration }} hydration points.</p>
          </div>
          <div class="needs-chart-list" aria-label="Estimated hunger and hydration over the schedule">
            <article v-for="series in needsTimeline" :key="series.key" class="needs-chart">
              <div class="needs-series-heading"><strong>{{ series.label }}</strong></div>
              <div class="phase-axis">
                <span v-for="phase in phaseAxis.bands" :key="phase.id" :style="{ left: `${phase.left}%`, width: `${phase.width}%` }">{{ phase.label }}</span>
              </div>
              <div class="needs-axis"><span v-for="tick in phaseAxis.ticks" :key="tick.key" :style="{ left: `${tick.left}%` }">{{ tick.label }}</span></div>
              <div class="needs-plot-wrap">
                <div class="needs-range"><span>{{ series.max }}</span><span>0</span></div>
                <svg class="needs-plot" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  <polyline :class="`needs-line-${series.key}`" :points="series.line" />
                </svg>
                <i v-for="phase in phaseAxis.boundaries" :key="phase.id" class="phase-boundary" :style="{ left: `${phase.left}%` }" aria-hidden="true" />
                <template v-for="(transition, index) in series.transitions" :key="`${transition.time}-${transition.state}`">
                  <i class="needs-transition-dot" :class="`state-${transition.state.toLowerCase()}`"
                    :style="{ left: `${transition.x}%`, top: `${transition.y}%` }"
                    :title="`${transition.state} at ${transition.phase} ${transition.clock}`" />
                  <span class="needs-transition-label" :class="[`state-${transition.state.toLowerCase()}`, transition.anchor]"
                    :style="{ left: `${transition.x}%`, top: `${transition.y}%`, '--label-offset': `${(index % 3) * 1.3}em` }">
                    {{ transition.state }} at {{ transition.phase }} {{ transition.clock }}
                  </span>
                </template>
              </div>
            </article>
            <p class="timeline-note">Dots mark when a planned schedule changes hunger or hydration status. The estimate uses resting decay; activity can change those rates.</p>
          </div>
        </template>
      </section>
      <section class="chemical-balance-section" aria-labelledby="chemical-balance-title">
        <div class="section-heading">
          <div><h2 id="chemical-balance-title">Bloodstream and stomach contents</h2><p>Track how each planned intake changes the shared chemical capacity over time.</p></div>
        </div>
        <div class="starting-contents">
          <div class="starting-contents-heading"><strong>Starting contents</strong><span>Optional: enter chemicals already in the body when the plan begins.</span></div>
          <div class="starting-content-form">
            <q-select v-model="startingEntry.reagentId" outlined dense dark use-input emit-value map-options input-debounce="0"
              :options="startingReagentOptions" label="Chemical" aria-label="Starting chemical" @filter="filterStartingReagents">
              <template #no-option><q-item><q-item-section class="no-match">No matching chemicals.</q-item-section></q-item></template>
            </q-select>
            <q-select v-model="startingEntry.compartment" outlined dense dark emit-value map-options :options="compartmentOptions" label="Put it in" />
            <q-input v-model.number="startingEntry.amount" outlined dense dark type="number" min="0.01" max="600" step="0.1" label="Amount" suffix="U" />
            <q-btn unelevated no-caps color="positive" icon="add" label="Add" :disable="!startingEntry.reagentId || !(Number(startingEntry.amount) > 0)" @click="addStartingContent" />
          </div>
          <div v-if="startingBlood.length || startingStomach.length" class="starting-levels">
            <div v-for="entry in startingBlood" :key="`blood-${entry.reagentId}`" class="starting-level">
              <span><strong>Bloodstream</strong> · {{ reagentName(entry.reagentId) }}</span>
              <q-input v-model.number="entry.amount" outlined dense dark type="number" min="0" max="600" step="0.1" suffix="U" :aria-label="`Starting ${reagentName(entry.reagentId)} bloodstream amount`" />
              <q-btn flat round dense icon="close" :aria-label="`Remove starting ${reagentName(entry.reagentId)} bloodstream amount`" @click="removeStartingContent(startingBlood, entry.reagentId)" />
            </div>
            <div v-for="entry in startingStomach" :key="`stomach-${entry.reagentId}`" class="starting-level">
              <span><strong>Stomach</strong> · {{ reagentName(entry.reagentId) }}</span>
              <q-input v-model.number="entry.amount" outlined dense dark type="number" min="0" max="600" step="0.1" suffix="U" :aria-label="`Starting ${reagentName(entry.reagentId)} stomach amount`" />
              <q-btn flat round dense icon="close" :aria-label="`Remove starting ${reagentName(entry.reagentId)} stomach amount`" @click="removeStartingContent(startingStomach, entry.reagentId)" />
            </div>
            <q-input v-if="startingStomach.length" v-model.number="startingAbsorptionSeconds" outlined dense dark type="number" min="0" max="600" label="Starting stomach absorbs in" suffix="seconds" />
          </div>
        </div>

        <div v-if="chemicalBalance" class="chemical-balance-card">
          <div class="balance-scrubber-heading">
            <strong>Contents at {{ formatTimelineAt(balanceCursorSeconds) }}</strong>
            <q-input v-model.number="balanceCursorSeconds" outlined dense dark type="number" min="0" :max="chemicalBalance.duration" step="1" label="Inspect second" suffix="s" />
          </div>
          <q-slider v-model="balanceCursorSeconds" dark color="positive" label-text-color="dark" :min="0" :max="chemicalBalance.duration" :step="1" label label-always :label-value="formatPlanTime(balanceCursorSeconds)" aria-label="Choose the time to inspect body chemical contents" />
          <div class="balance-chart-legend"><span><i class="blood-legend" />Bloodstream</span><span><i class="stomach-legend" />Stomach</span><small>Each compartment holds {{ chemicalBalance.capacity }} U</small></div>
          <div class="balance-chart-wrap">
            <div class="balance-chart-range"><span>{{ chemicalBalance.capacity }} U</span><span>0 U</span></div>
            <svg class="balance-chart" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Bloodstream and stomach total contents across the plan">
              <polyline class="blood-line" :points="chemicalBalanceLines.blood" />
              <polyline class="stomach-line" :points="chemicalBalanceLines.stomach" />
              <line v-for="phase in phaseAxis.boundaries" :key="phase.id" class="balance-boundary" :x1="phase.left" y1="0" :x2="phase.left" y2="100" />
              <line v-for="marker in markers" :key="marker.id" class="balance-intake-marker" :x1="marker.time / chemicalBalance.duration * 100" y1="0" :x2="marker.time / chemicalBalance.duration * 100" y2="100" :title="`${marker.phase} ${marker.clock}`" />
            </svg>
          </div>
          <div class="balance-readings">
            <article>
              <h3>Bloodstream <span>{{ amount(chemicalAtCursor.bloodTotal) }} / {{ chemicalBalance.capacity }} U</span></h3>
              <p>{{ amount(chemicalAtCursor.bloodRoom) }} U available</p>
              <ul v-if="chemicalAtCursor.bloodContents.length"><li v-for="entry in chemicalAtCursor.bloodContents" :key="entry.id">{{ entry.name }} · {{ amount(entry.amount) }} U</li></ul>
              <p v-else class="empty-balance">No chemicals in the bloodstream at this time.</p>
            </article>
            <article>
              <h3>Stomach <span>{{ amount(chemicalAtCursor.stomachTotal) }} / {{ chemicalBalance.stomachCapacity }} U</span></h3>
              <p>{{ amount(chemicalAtCursor.stomachRoom) }} U available<span v-if="chemicalAtCursor.stomachTotal > 0"> · absorbs in {{ chemicalAtCursor.absorbsIn }} s</span></p>
              <ul v-if="chemicalAtCursor.stomachContents.length"><li v-for="entry in chemicalAtCursor.stomachContents" :key="entry.id">{{ entry.name }} · {{ amount(entry.amount) }} U</li></ul>
              <p v-else class="empty-balance">No chemicals waiting in the stomach.</p>
            </article>
          </div>
          <div v-if="balanceCheckpoints.length || balanceAbsorptions.length" class="balance-checkpoints">
            <strong v-if="balanceCheckpoints.length">At planned consumption steps</strong>
            <p v-for="checkpoint in balanceCheckpoints" :key="checkpoint.eventId">{{ checkpoint.phase }} {{ checkpoint.clock }} · Blood {{ amount(checkpoint.bloodTotal) }} U ({{ amount(checkpoint.bloodRoom) }} U free) · Stomach {{ amount(checkpoint.stomachTotal) }} U</p>
            <template v-for="checkpoint in balanceAbsorptions" :key="`absorb-${checkpoint.time}`">
              <strong>Stomach absorption · {{ checkpoint.phase }} {{ checkpoint.clock }}</strong>
              <p>{{ amount(checkpoint.absorbed) }} U enters the bloodstream<span v-if="checkpoint.lostAtAbsorption > 0"> · {{ amount(checkpoint.lostAtAbsorption) }} U could not fit and is lost</span></p>
            </template>
          </div>
        </div>
        <p class="timeline-note">Swallowed chemicals share a {{ chemicalBalance.stomachCapacity }} U stomach batch and its timer restarts with each successful intake. After {{ chemicalBalance.absorbSeconds }} seconds, the batch moves into the bloodstream, which holds up to {{ chemicalBalance.capacity }} U. Capacity overflow is not queued for later. The estimate tracks volume and metabolism; it does not simulate reactions or special meal replacement rules.</p>
      </section>
    </template>
  </main>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { readLoadoutRecipeOutputs } from './loadout-recipe-output.js';
import { buildChemicalBalance, buildConsumptionTimeline, foodConsumptionOptions, gameConsumptionOptions, formatPlanTime, recipeConsumptionOptions } from './consumption-planner.js';

let nextId = 0;
const phaseOptions = [
  { label: 'Preparation', value: 'prep' },
  { label: 'Round', value: 'round' },
  { label: 'Evacuation', value: 'evac' },
];
const phaseDurations = reactive({ prep: 15, round: 60, evac: 15 });
const phaseOrder = ['prep', 'round', 'evac'];
function phaseDuration(phase) { return Math.min(1440, Math.max(1, Number(phaseDurations[phase]) || 1)); }
const planDurationSeconds = computed(() => phaseOrder.reduce((sum, phase) => sum + phaseDuration(phase), 0) * 60);
function phaseLabel(phase) { return phaseOptions.find(({ value }) => value === phase)?.label || 'Preparation'; }
function formatClock(minutes) {
  const seconds = Math.round(Math.max(0, Number(minutes) || 0) * 60);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
function eventTimeMinutes(event) {
  const offset = phaseOrder.slice(0, phaseOrder.indexOf(event.phase)).reduce((sum, phase) => sum + phaseDuration(phase), 0);
  const remaining = Math.min(phaseDuration(event.phase), Math.max(0, Number(event.clockMinutes) || 0));
  return offset + phaseDuration(event.phase) - remaining;
}
function phaseTimeAtElapsed(seconds) {
  let elapsed = Math.max(0, Number(seconds) || 0) / 60;
  for (const phase of phaseOrder) {
    const duration = phaseDuration(phase);
    if (elapsed < duration || phase === phaseOrder.at(-1)) {
      return { phase: phaseLabel(phase), clock: formatClock(duration - Math.min(elapsed, duration)) };
    }
    elapsed -= duration;
  }
  return { phase: phaseLabel('evac'), clock: '0:00' };
}
function formatTimelineAt(seconds) {
  const { phase, clock } = phaseTimeAtElapsed(seconds);
  return `${phase} ${clock}`;
}
const newEvent = (phase = 'prep', clockMinutes = phaseDuration(phase)) => ({
  id: ++nextId, phase, clockMinutes, candidate: null, filteredOptions: null, doses: [],
});
const events = ref([newEvent()]);
watch(phaseDurations, () => {
  for (const phase of phaseOrder) phaseDurations[phase] = phaseDuration(phase);
  for (const event of events.value) event.clockMinutes = Math.min(Number(event.clockMinutes) || 0, phaseDuration(event.phase));
}, { deep: true });
const foods = ref([]);
const reagents = ref([]);
const builtInItems = ref([]);
const savedOutputs = ref([]);
const showNeeds = ref(false);
const needsRules = ref({ startHunger: 450, startHydration: 500, hungerMax: 550, hydrationMax: 600 });
const startingHunger = ref(450);
const startingHydration = ref(500);
const startingBlood = ref([]);
const startingStomach = ref([]);
const startingAbsorptionSeconds = ref(10);
const startingEntry = ref({ reagentId: null, compartment: 'blood', amount: 1 });
const startingReagentOptions = ref([]);
const startingSearch = ref('');
const balanceCursorSeconds = ref(0);
const compartmentOptions = [
  { label: 'Bloodstream', value: 'blood' },
  { label: 'Stomach', value: 'stomach' },
];
watch(planDurationSeconds, (value) => { balanceCursorSeconds.value = Math.min(balanceCursorSeconds.value, value); });
const loading = ref(true);
const error = ref('');
const routeOptions = [
  { label: 'Swallow', value: 'oral' },
  { label: 'Inject', value: 'injection' },
];
const options = computed(() => [
  ...gameConsumptionOptions(builtInItems.value, foods.value),
  ...recipeConsumptionOptions(savedOutputs.value, new Set(reagents.value.filter(({ sourceable }) => sourceable).map(({ name }) => name))),
  ...foodConsumptionOptions(foods.value),
]);
const itemIndex = computed(() => new Map(options.value.map((item) => [item.key, item])));
const eventsForTimeline = computed(() => events.value.map((event) => ({ ...event, minutes: eventTimeMinutes(event) })));
const timeline = computed(() => buildConsumptionTimeline(eventsForTimeline.value, options.value, reagents.value, {
  ...needsRules.value,
  startHunger: Number(startingHunger.value) || 0,
  startHydration: Number(startingHydration.value) || 0,
}, planDurationSeconds.value));
const chemicalBalance = computed(() => buildChemicalBalance(eventsForTimeline.value, options.value, reagents.value,
  startingBlood.value, startingStomach.value, {
    bloodCapacity: needsRules.value.bloodCapacity,
    stomachCapacity: needsRules.value.stomachCapacity,
    stomachAbsorbSeconds: needsRules.value.stomachAbsorbSeconds,
    startingAbsorptionSeconds: startingAbsorptionSeconds.value,
    durationSeconds: planDurationSeconds.value,
  }));
const chemicalAtCursor = computed(() => {
  const time = Math.min(chemicalBalance.value.duration, Math.max(0, Number(balanceCursorSeconds.value) || 0));
  const bloodTotal = chemicalBalance.value.bloodPoints[time]?.value || 0;
  const stomachTotal = chemicalBalance.value.stomachPoints[time]?.value || 0;
  const contents = (compartment) => chemicalBalance.value.levels
    .map((track) => ({ id: track.id, name: track.name, amount: track[compartment][time]?.value || 0 }))
    .filter(({ amount }) => amount > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    bloodTotal, bloodRoom: Math.max(0, chemicalBalance.value.capacity - bloodTotal), bloodContents: contents('blood'),
    stomachTotal, stomachRoom: Math.max(0, chemicalBalance.value.stomachCapacity - stomachTotal), stomachContents: contents('stomach'),
    absorbsIn: chemicalBalance.value.stomachTimerPoints[time]?.value || 0,
  };
});
const chemicalBalanceLines = computed(() => ({
  blood: chemicalBalance.value.bloodPoints.map(({ time, value }) => `${time / chemicalBalance.value.duration * 100},${100 - value / chemicalBalance.value.capacity * 100}`).join(' '),
  stomach: chemicalBalance.value.stomachPoints.map(({ time, value }) => `${time / chemicalBalance.value.duration * 100},${100 - value / chemicalBalance.value.stomachCapacity * 100}`).join(' '),
}));
const balanceCheckpoints = computed(() => chemicalBalance.value.snapshots
  .filter((point) => point.kind === 'consumption' && events.value.find((event) => event.id === point.eventId)?.doses.length)
  .map((point) => ({ ...point, ...phaseTimeAtElapsed(point.time) })));
const balanceAbsorptions = computed(() => chemicalBalance.value.snapshots
  .filter((point) => point.kind === 'absorption')
  .map((point) => ({ ...point, ...phaseTimeAtElapsed(point.time) })));
const eventBalances = computed(() => new Map(chemicalBalance.value.snapshots.filter(({ kind }) => kind === 'consumption').map((point) => [point.eventId, point])));
const needsTimeline = computed(() => timeline.value.needs.map((series) => ({
  ...series,
  transitions: series.transitions.map((transition) => {
    const x = transition.time / timeline.value.duration * 100;
    return { ...transition, ...phaseTimeAtElapsed(transition.time), x, y: 100 - transition.value / series.max * 100,
      anchor: x < 12 ? 'anchor-start' : x > 88 ? 'anchor-end' : '' };
  }),
  line: series.points.map(({ time, value }) => `${time / timeline.value.duration * 100},${100 - value / series.max * 100}`).join(' '),
})));
const bloodGraphs = computed(() => chemicalBalance.value.levels
  .filter((track) => track.blood.some(({ value }) => value > 0))
  .map((track) => {
    const reagent = reagents.value.find(({ id }) => id === track.id);
    const overdose = reagent && !reagent.cannotOverdose ? Number(reagent.overdose) / 100 : 0;
    const critical = reagent && !reagent.cannotOverdose ? Number(reagent.critical) / 100 : 0;
    const maxAmount = Math.max(0, ...track.blood.map(({ value }) => value));
    const max = Math.max(1, maxAmount, overdose, critical) * 1.08;
    const thresholds = [
      ...(overdose > 0 ? [{ kind: 'overdose', label: 'OD', value: overdose }] : []),
      ...(critical > 0 ? [{ kind: 'critical', label: 'Critical OD', value: critical }] : []),
    ].map((threshold) => ({ ...threshold, y: 100 - threshold.value / max * 100 }));
    const transitions = chemicalBalance.value.overdoseEvents.filter(({ id }) => id === track.id).map((transition) => {
      const x = transition.time / chemicalBalance.value.duration * 100;
      const y = 100 - transition.amount / max * 100;
      return {
        ...transition, x, y,
        ...phaseTimeAtElapsed(transition.time),
        anchorX: x < 18 ? 'anchor-start' : x > 82 ? 'anchor-end' : '',
        anchorY: y < 22 ? 'anchor-below' : '',
      };
    });
    const finalAmount = chemicalBalance.value.final.bloodContents.find(({ id }) => id === track.id)?.amount || 0;
    return {
      id: track.id, name: track.name, max, thresholds, transitions,
      line: track.blood.map(({ time, value }) => `${time / chemicalBalance.value.duration * 100},${100 - value / max * 100}`).join(' '),
      overdosedAtEnd: overdose > 0 && finalAmount > overdose,
    };
  }));
const phaseAxis = computed(() => {
  const bands = [];
  const ticks = [];
  const boundaries = [];
  const totalMinutes = phaseOrder.reduce((sum, phase) => sum + phaseDuration(phase), 0);
  const tickStep = totalMinutes > 180 ? 60 : totalMinutes > 75 ? 15 : totalMinutes > 35 ? 10 : 5;
  let offset = 0;
  for (const phase of phaseOrder) {
    const minutes = phaseDuration(phase);
    const duration = minutes * 60;
    bands.push({ id: phase, label: phaseLabel(phase), left: offset / timeline.value.duration * 100,
      width: duration / timeline.value.duration * 100 });
    for (let clock = minutes; clock > 0; clock -= tickStep) {
      const elapsed = offset + (minutes - clock) * 60;
      ticks.push({ key: `${phase}-${clock}`, left: elapsed / timeline.value.duration * 100, label: formatClock(clock) });
    }
    offset += duration;
    if (phase !== phaseOrder.at(-1)) boundaries.push({ id: phase, left: offset / timeline.value.duration * 100 });
  }
  ticks.push({ key: 'evac-zero', left: 100, label: '0:00' });
  return { bands, ticks, boundaries };
});
const markers = computed(() => eventsForTimeline.value.filter(({ doses }) => doses.length).map((event) => ({
  id: event.id,
  time: event.minutes * 60,
  phase: phaseLabel(event.phase),
  clock: formatClock(event.clockMinutes),
})));

function itemFor(key) { return itemIndex.value.get(key); }
function reagentName(id) { return reagents.value.find((reagent) => reagent.id === id)?.name || id || 'Chemical'; }
function amount(value) { return (Number(value) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
function eventBalance(id) { return eventBalances.value.get(id); }
function filterStartingReagents(value, update) {
  startingSearch.value = String(value || '').trim().toLocaleLowerCase();
  update(() => {
    startingReagentOptions.value = reagents.value
      .filter(({ name, id }) => !startingSearch.value || `${name} ${id}`.toLocaleLowerCase().includes(startingSearch.value))
      .map(({ name, id }) => ({ label: name, value: id }));
  });
}
function addStartingContent() {
  const list = startingEntry.value.compartment === 'stomach' ? startingStomach.value : startingBlood.value;
  const existing = list.find(({ reagentId }) => reagentId === startingEntry.value.reagentId);
  if (existing) existing.amount = (Number(existing.amount) || 0) + Number(startingEntry.value.amount);
  else list.push({ reagentId: startingEntry.value.reagentId, amount: Number(startingEntry.value.amount) });
  startingEntry.value = { ...startingEntry.value, reagentId: null, amount: 1 };
}
function removeStartingContent(list, id) {
  const index = list.findIndex((entry) => entry.reagentId === id);
  if (index >= 0) list.splice(index, 1);
}
function itemDetails(key) { return itemFor(key)?.contents.join(' · ') || 'No reagent contents listed'; }
function filterOptions(event, value, update) {
  const query = String(value || '').trim().toLocaleLowerCase();
  update(() => {
    event.filteredOptions = query
      ? options.value.filter((item) => `${item.label} ${item.name} ${item.contents.join(' ')}`.toLocaleLowerCase().includes(query))
      : null;
  });
}
function selectOptions(event) {
  const filtered = event.filteredOptions ?? options.value;
  const selected = options.value.find(({ key }) => key === event.candidate);
  return selected && !filtered.some(({ key }) => key === selected.key) ? [selected, ...filtered] : filtered;
}
function addEvent() {
  const latest = Math.max(0, ...eventsForTimeline.value.map(({ minutes }) => Number(minutes) || 0));
  const next = Math.min(planDurationSeconds.value / 60, latest + 1);
  let elapsed = next;
  let phase = 'evac';
  let clockMinutes = 0;
  for (const candidate of phaseOrder) {
    const duration = phaseDuration(candidate);
    if (elapsed < duration || candidate === phaseOrder.at(-1)) {
      phase = candidate;
      clockMinutes = duration - Math.min(elapsed, duration);
      break;
    }
    elapsed -= duration;
  }
  events.value.push(newEvent(phase, clockMinutes));
}
function changeEventPhase(event, phase) { event.phase = phase; event.clockMinutes = phaseDuration(phase); }
function changeEventClock(event, minutes) { event.clockMinutes = Math.min(phaseDuration(event.phase), Math.max(0, Number(minutes) || 0)); }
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
      startingAbsorptionSeconds.value = medicalData.needs.stomachAbsorbSeconds;
    }
    startingReagentOptions.value = reagents.value.map(({ name, id }) => ({ label: name, value: id }));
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
.planner-schedule,.planner-timeline { display:grid; gap:var(--space-2); min-width:0; }
.planner-schedule { margin-bottom:var(--space-4); }
.section-heading { align-items:flex-end; margin-bottom:var(--space-1); }
.section-heading h2 { margin:0; font-size:1.25rem; }
.section-heading p { margin:var(--space-1) 0 0; color:var(--color-text-soft); }
.schedule-actions { display:flex; align-items:flex-end; flex-wrap:wrap; gap:var(--space-1); }
.schedule-actions :deep(.q-field) { width:112px; }
.add-time-entry-row { display:flex; justify-content:flex-start; padding-top:var(--space-1); }
.phase-plan-note { margin:0; color:var(--color-text-soft); font-size:.85rem; }
.time-entry { display:grid; gap:var(--space-2); min-width:0; padding:var(--space-2); border:1px solid var(--color-border-divider); border-radius:var(--radius-card); background:var(--color-surface-panel); }
.time-entry-heading h3 { margin:0; font-size:1rem; }
.time-entry-controls { justify-content:flex-end; flex-wrap:wrap; }
.time-entry-controls :deep(.q-select) { width:145px; }
.time-entry-controls :deep(.q-input) { width:132px; }
.dose-add-row { align-items:stretch; }
.dose-add-row :deep(.q-select) { flex:1; min-width:0; }
.dose-add-row :deep(.q-field__control),.dose-add-row :deep(.q-field__native) { min-width:0; }
.consumable-selected-label { display:block; flex:0 1 auto; min-width:0; max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.dose-add-row :deep(.q-item__label) { white-space:normal; overflow-wrap:anywhere; }
.no-match { color:var(--color-text-soft); }
.dose-add-row > .q-btn { align-self:stretch; }
.planned-doses { display:grid; gap:var(--space-1); margin:0; padding:0; list-style:none; }
.planned-dose { display:grid; grid-template-columns:minmax(160px,1fr) 125px 150px auto; padding:var(--space-1); border-radius:var(--radius-control); background:var(--color-surface-card); }
.dose-name { min-width:0; display:grid; gap:2px; }
.dose-name strong,.dose-name small { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.dose-name small { color:var(--color-text-soft); font-size:.8rem; }
.route-label { justify-self:center; color:var(--color-text-soft); }
.empty-entry { margin:0; color:var(--color-text-soft); font-size:.9rem; }
.planner-timeline { position:sticky; z-index:5; top:calc(var(--height-toolbar) + var(--space-2)); grid-template-rows:auto minmax(0,1fr) auto; max-height:min(48dvh, 520px); min-height:0; padding:var(--space-2); border:1px solid var(--color-border-divider); border-radius:var(--radius-card); background:var(--color-surface-floating); box-shadow:0 4px 16px #0006; }
.planner-timeline > .section-heading { min-width:0; }
.planner-timeline > .section-heading > div { min-width:0; }
.planner-timeline .timeline-scroll { max-width:100%; max-height:min(31dvh, 350px); min-height:0; overflow:auto; overscroll-behavior:contain; border:1px solid var(--color-border-divider); border-radius:var(--radius-card); background:var(--color-surface-panel); }
.timeline-layout { min-width:980px; padding:var(--space-1) var(--space-2); }
.timeline-row { display:grid; grid-template-columns:300px minmax(650px,1fr); align-items:stretch; min-height:70px; border-bottom:1px solid var(--color-border-divider); }
.timeline-row:last-child { border-bottom:0; }
.timeline-label { display:grid; align-content:center; gap:3px; min-width:0; padding:var(--space-1) var(--space-2) var(--space-1) 0; }
.timeline-label strong { font-size:.95rem; }
.timeline-label small { color:var(--color-text-soft); font-size:.78rem; line-height:1.3; }
.tone-bad strong { color:var(--color-warning-text, #ffb68c); }
.tone-good strong { color:var(--color-positive-outline); }
.timeline-plot { position:relative; min-height:52px; background-image:linear-gradient(to right, var(--color-border-divider) 1px, transparent 1px); background-size:10% 100%; }
.timeline-axis,.timeline-axis-plot { min-height:62px; }
.timeline-phase-axis,.phase-axis { position:absolute; inset:0 0 auto; height:21px; display:flex; overflow:hidden; border-bottom:1px solid var(--color-border-divider); }
.timeline-phase-axis span,.phase-axis span { position:absolute; display:flex; align-items:center; justify-content:center; height:100%; overflow:hidden; border-inline-end:1px solid var(--color-border-divider); background:color-mix(in srgb, var(--color-positive-outline) 12%, var(--color-surface-panel)); color:var(--color-text-primary); font-size:.72rem; font-weight:700; white-space:nowrap; }
.timeline-axis .timeline-label { color:var(--color-text-soft); font-size:.85rem; }
.axis-tick { position:absolute; top:25px; transform:translateX(-50%); color:var(--color-text-soft); font-size:.74rem; white-space:nowrap; }
.axis-tick:first-child { transform:none; }
.axis-tick:last-child { transform:translateX(-100%); }
.phase-boundary { position:absolute; z-index:1; top:0; bottom:0; width:1px; border-left:1px dashed var(--color-text-muted); opacity:.75; pointer-events:none; }
.intake-marker { position:absolute; z-index:1; top:0; bottom:0; width:1px; background:repeating-linear-gradient(to bottom, var(--color-positive-outline) 0 3px, transparent 3px 6px); opacity:.75; }
.active-segment { position:absolute; top:50%; height:18px; min-width:3px; transform:translateY(-50%); border:1px solid transparent; border-radius:999px; }
.segment-good { border-color:var(--color-positive-outline); background:color-mix(in srgb, var(--color-positive-outline) 62%, transparent); }
.segment-bad { border-color:#ffb68c; background:color-mix(in srgb, #ffb68c 58%, transparent); }
.timeline-note { margin:var(--space-1) 0 0; color:var(--color-text-soft); font-size:.84rem; }
.blood-level-section { display:grid; gap:var(--space-2); margin-top:var(--space-4); }
.blood-graphs { display:grid; gap:var(--space-2); }
.blood-graph-card { display:grid; gap:var(--space-1); padding:var(--space-2); border:1px solid var(--color-border-divider); border-radius:var(--radius-card); background:var(--color-surface-panel); }
.blood-graph-heading { display:flex; align-items:center; flex-wrap:wrap; gap:var(--space-1) var(--space-2); }
.blood-graph-heading h3 { margin:0; font-size:1rem; }
.blood-thresholds { display:flex; flex-wrap:wrap; gap:var(--space-1) var(--space-2); }
.blood-thresholds span,.no-overdose-threshold { color:var(--color-text-soft); font-size:.8rem; }
.blood-thresholds .threshold-overdose { color:#ffd27a; }
.blood-thresholds .threshold-critical { color:#ff9999; }
.overdose-end-status { margin-left:auto; color:#ff9999; font-size:.8rem; }
.blood-phase-axis { position:relative; inset:auto; height:20px; }
.blood-phase-axis span { font-size:.68rem; }
.blood-time-axis { height:18px; font-size:.68rem; }
.blood-time-axis span { transform:translateX(-50%); }
.blood-time-axis span:first-child { transform:none; }
.blood-time-axis span:last-child { transform:translateX(-100%); }
.blood-plot-wrap { position:relative; height:190px; margin-left:3rem; background:repeating-linear-gradient(to bottom, transparent 0 calc(25% - 1px), var(--color-border-divider) calc(25% - 1px) 25%); }
.blood-plot-range { position:absolute; z-index:1; inset:0 auto 0 -3rem; display:flex; flex-direction:column; justify-content:space-between; width:2.7rem; color:var(--color-text-muted); font-size:.7rem; text-align:right; }
.blood-plot { position:absolute; inset:0; display:block; width:100%; height:100%; overflow:visible; }
.blood-level-line { fill:none; stroke:#76cbd4; stroke-width:2; vector-effect:non-scaling-stroke; }
.blood-threshold-line { stroke-width:1.2; stroke-dasharray:5 4; vector-effect:non-scaling-stroke; opacity:.85; }
.blood-threshold-line.threshold-overdose { stroke:#ffd27a; }
.blood-threshold-line.threshold-critical { stroke:#ff7777; }
.blood-phase-boundary { position:absolute; z-index:1; top:0; bottom:0; width:1px; border-left:1px dashed var(--color-text-muted); opacity:.75; pointer-events:none; }
.overdose-transition-dot { position:absolute; z-index:3; width:10px; height:10px; transform:translate(-50%,-50%); border:2px solid var(--color-surface-panel); border-radius:50%; box-shadow:0 0 0 1px #111a14; }
.overdose-transition-dot.transition-overdose { background:#ffd27a; }
.overdose-transition-dot.transition-critical { background:#ff7777; }
.overdose-transition-dot.is-clear { background:var(--color-surface-panel); }
.overdose-transition-callout { --callout-stack:0em; position:absolute; z-index:4; transform:translate(-50%,calc(-100% - var(--callout-stack) - 5px)); max-width:250px; padding:4px 7px; border:1px solid currentColor; border-radius:5px; background:#101713; font-size:.72rem; font-weight:700; line-height:1.25; white-space:nowrap; box-shadow:0 1px 4px #0009; pointer-events:none; }
.overdose-transition-callout.transition-overdose { color:#ffdc91; }
.overdose-transition-callout.transition-critical { color:#ffaaaa; }
.overdose-transition-callout.is-clear { color:var(--color-text-soft); }
.overdose-transition-callout.anchor-start { transform:translate(0,calc(-100% - var(--callout-stack) - 5px)); }
.overdose-transition-callout.anchor-end { transform:translate(-100%,calc(-100% - var(--callout-stack) - 5px)); }
.overdose-transition-callout.anchor-below { transform:translate(-50%,calc(5px + var(--callout-stack))); }
.overdose-transition-callout.anchor-start.anchor-below { transform:translate(0,calc(5px + var(--callout-stack))); }
.overdose-transition-callout.anchor-end.anchor-below { transform:translate(-100%,calc(5px + var(--callout-stack))); }
.needs-section { display:grid; gap:var(--space-2); margin-top:var(--space-4); }
.needs-heading { display:flex; justify-content:space-between; align-items:center; gap:var(--space-2); }
.needs-heading h2 { margin:0; font-size:1.25rem; }
.needs-heading p,.needs-controls p { margin:var(--space-1) 0 0; color:var(--color-text-soft); }
.needs-controls { display:flex; align-items:flex-end; gap:var(--space-2); flex-wrap:wrap; }
.needs-controls :deep(.q-field) { width:min(100%,220px); }
.needs-controls p { flex:1 1 240px; }
.needs-chart-list { display:grid; gap:var(--space-2); }
.needs-chart { display:grid; gap:var(--space-1); padding:var(--space-2); border:1px solid var(--color-border-divider); border-radius:var(--radius-card); background:var(--color-surface-panel); }
.needs-series-heading { color:var(--color-text-primary); }
.phase-axis { position:relative; inset:auto; height:22px; }
.needs-axis { position:relative; height:20px; color:var(--color-text-muted); font-size:.72rem; }
.needs-axis span { position:absolute; top:0; transform:translateX(-50%); white-space:nowrap; }
.needs-axis span:first-child { transform:none; }
.needs-axis span:last-child { transform:translateX(-100%); }
.needs-plot-wrap { position:relative; height:280px; margin-left:2.3rem; background:repeating-linear-gradient(to bottom, transparent 0 calc(25% - 1px), var(--color-border-divider) calc(25% - 1px) 25%); }
.needs-range { position:absolute; z-index:2; inset:0 auto 0 -2.3rem; display:flex; flex-direction:column; justify-content:space-between; width:2rem; color:var(--color-text-muted); font-size:.7rem; text-align:right; }
.needs-plot { position:absolute; inset:0; display:block; width:100%; height:100%; overflow:visible; }
.needs-plot polyline { fill:none; stroke-width:1.5; vector-effect:non-scaling-stroke; }
.needs-line-hunger { stroke:#e5b960; }.needs-line-hydration { stroke:#70bed7; }
.needs-transition-dot { position:absolute; z-index:3; width:11px; height:11px; transform:translate(-50%,-50%); border:2px solid var(--color-surface-panel); border-radius:50%; background:var(--color-text-primary); box-shadow:0 0 0 1px #121a15; }
.needs-transition-label { --label-offset:0em; position:absolute; z-index:4; max-width:190px; transform:translate(-50%,calc(-100% - var(--label-offset))); padding:3px 6px; border:1px solid var(--color-border-divider); border-radius:5px; background:#101713; color:var(--color-text-primary); font-size:.72rem; font-weight:700; line-height:1.2; white-space:nowrap; box-shadow:0 1px 4px #0009; pointer-events:none; }
.needs-transition-label.anchor-start { transform:translate(0,calc(-100% - var(--label-offset))); }
.needs-transition-label.anchor-end { transform:translate(-100%,calc(-100% - var(--label-offset))); }
.state-peckish,.state-thirsty { border-color:#e5b960; }
.state-hungry,.state-parched { border-color:#ffad66; }
.state-starving,.state-dehydrated { border-color:#ff7777; color:#ffd3d3; }
.state-sated,.state-hydrated { border-color:#70bed7; }
.chemical-balance-section { display:grid; gap:var(--space-2); margin-top:var(--space-4); }
.starting-contents,.chemical-balance-card { display:grid; gap:var(--space-2); padding:var(--space-2); border:1px solid var(--color-border-divider); border-radius:var(--radius-card); background:var(--color-surface-panel); }
.starting-contents-heading,.balance-scrubber-heading { display:flex; align-items:baseline; justify-content:space-between; gap:var(--space-2); }
.starting-contents-heading span,.balance-scrubber-heading span { color:var(--color-text-soft); font-size:.85rem; }
.starting-content-form { display:grid; grid-template-columns:minmax(190px,1fr) 160px 130px auto; align-items:end; gap:var(--space-1); }
.starting-levels { display:grid; gap:var(--space-1); }
.starting-level { display:grid; grid-template-columns:minmax(0,1fr) 120px auto; align-items:center; gap:var(--space-1); padding:var(--space-1); background:var(--color-surface-card); border-radius:var(--radius-control); }
.starting-level > span { min-width:0; color:var(--color-text-soft); overflow-wrap:anywhere; }
.starting-level > span strong { color:var(--color-text-primary); }
.starting-levels > :deep(.q-field) { width:min(100%,240px); }
.event-balance { display:flex; flex-wrap:wrap; gap:var(--space-1) var(--space-3); padding:var(--space-1) var(--space-2); border-inline-start:3px solid var(--color-positive-outline); background:var(--color-surface-card); color:var(--color-text-soft); font-size:.82rem; font-variant-numeric:tabular-nums; }
.balance-scrubber-heading strong { font-size:1rem; }
.balance-scrubber-heading span { font-variant-numeric:tabular-nums; }
.balance-scrubber-heading :deep(.q-field) { width:150px; }
.balance-chart-legend { display:flex; align-items:center; flex-wrap:wrap; gap:var(--space-2); color:var(--color-text-soft); font-size:.8rem; }
.balance-chart-legend span { display:flex; align-items:center; gap:6px; }
.balance-chart-legend i { display:inline-block; width:18px; height:3px; border-radius:2px; }
.blood-legend { background:#70bed7; }.stomach-legend { background:#e5b960; }
.balance-chart-legend small { margin-left:auto; color:var(--color-text-muted); }
.balance-chart-wrap { position:relative; height:210px; margin-left:3.6rem; background:repeating-linear-gradient(to bottom, transparent 0 calc(25% - 1px), var(--color-border-divider) calc(25% - 1px) 25%); }
.balance-chart-range { position:absolute; inset:0 auto 0 -3.6rem; display:flex; flex-direction:column; justify-content:space-between; width:3.2rem; color:var(--color-text-muted); font-size:.72rem; text-align:right; }
.balance-chart { display:block; width:100%; height:100%; overflow:visible; }
.balance-chart polyline { fill:none; stroke-width:2; vector-effect:non-scaling-stroke; }
.balance-chart .blood-line { stroke:#70bed7; }.balance-chart .stomach-line { stroke:#e5b960; }
.balance-chart .balance-boundary { stroke:var(--color-text-muted); stroke-width:.2; stroke-dasharray:1 .8; vector-effect:non-scaling-stroke; opacity:.8; }
.balance-chart .balance-intake-marker { stroke:var(--color-positive-outline); stroke-width:.25; stroke-dasharray:1 .8; vector-effect:non-scaling-stroke; opacity:.7; }
.balance-readings { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:var(--space-2); }
.balance-readings article { min-width:0; padding:var(--space-2); border:1px solid var(--color-border-divider); border-radius:var(--radius-control); background:var(--color-surface-card); }
.balance-readings h3 { display:flex; align-items:baseline; justify-content:space-between; flex-wrap:wrap; gap:var(--space-1); margin:0; font-size:1rem; }
.balance-readings h3 span { color:var(--color-positive-outline); font-size:.9rem; font-variant-numeric:tabular-nums; }
.balance-readings p { margin:4px 0; color:var(--color-text-soft); font-size:.82rem; }
.balance-readings ul { display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:2px var(--space-2); margin:var(--space-1) 0 0; padding-inline-start:1rem; color:var(--color-text-primary); font-size:.83rem; font-variant-numeric:tabular-nums; }
.balance-readings .empty-balance { color:var(--color-text-muted); font-style:italic; }
.balance-checkpoints { display:grid; gap:3px; padding-top:var(--space-1); border-top:1px solid var(--color-border-divider); font-size:.8rem; }
.balance-checkpoints p { margin:0; color:var(--color-text-soft); font-variant-numeric:tabular-nums; }
@media (max-width:700px) {
  .consumption-planner { width:100%; min-width:0; }
  .dose-add-row { min-width:0; }
  .planner-timeline { top:var(--height-toolbar); max-height:42dvh; padding:var(--space-1); gap:var(--space-1); }
  .planner-timeline .section-heading { gap:var(--space-1); }
  .planner-timeline .section-heading p { display:none; }
  .planner-timeline .section-heading > .q-btn { align-self:flex-end; }
  .planner-timeline .timeline-scroll { max-height:27dvh; }
  .planner-timeline .timeline-note { display:none; }
  .planner-heading { display:grid; }
  .needs-heading { align-items:flex-start; flex-direction:column; }
  .section-heading { align-items:flex-start; flex-direction:column; }
  .schedule-actions { width:100%; }
  .time-entry-heading { align-items:flex-start; }
  .time-entry-controls { justify-content:flex-start; }
  .starting-contents-heading,.balance-scrubber-heading { align-items:flex-start; flex-direction:column; }
  .starting-content-form { grid-template-columns:minmax(0,1fr) minmax(120px,auto); }
  .starting-content-form :deep(.q-select:first-child) { grid-column:1 / -1; }
  .starting-level { grid-template-columns:minmax(0,1fr) 100px auto; }
  .balance-chart-legend small { width:100%; margin-left:0; }
  .balance-readings { grid-template-columns:1fr; }
  .balance-chart-wrap { height:180px; }
  .planned-dose { grid-template-columns:minmax(0,1fr) auto auto; }
  .dose-name { grid-column:1 / -1; }
  .planned-dose :deep(.q-select) { min-width:115px; }
}
</style>
