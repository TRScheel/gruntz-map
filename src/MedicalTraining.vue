<template>
  <main v-if="fullScreen" class="triage-page" aria-labelledby="triage-training-title">
    <section v-if="targetingCase || !triageFits" class="triage-console" aria-labelledby="triage-training-title">
      <header class="console-header">
        <a class="console-home" href="/" aria-label="Gruntz Mapper home">
          <img class="brand-mark" src="/favicon.svg" alt="" width="29" height="29" />
          <span class="brand-word">gruntz<span>mapper</span></span>
        </a>
        <h1 id="triage-training-title">{{ trialMode ? 'Triage Trials' : 'Triage Training' }}</h1>
        <div v-if="triageFits && (practicePatient || (trialMode && simulationRules))" class="simulation-transport" role="group" aria-label="Simulation playback">
          <button type="button" aria-label="Quarter time" :disabled="trialFinished" :aria-pressed="simulationRunning && simulationSpeed === 0.25" @click="playSimulation(0.25)">¼×</button>
          <button type="button" aria-label="Half time" :disabled="trialFinished" :aria-pressed="simulationRunning && simulationSpeed === 0.5" @click="playSimulation(0.5)">½×</button>
          <button type="button" :disabled="trialFinished" :aria-pressed="simulationRunning && simulationSpeed === 1" @click="playSimulation(1)">Play</button>
          <button type="button" :disabled="!simulationRunning" @click="pauseSimulation">Pause</button>
          <button v-if="runActive" type="button" class="simulation-end" @click="stopSimulation">{{ trialFinished ? 'New run' : 'End run' }}</button>
        </div>
        <div v-if="triageFits && practicePatient" class="simulation-case">
          <label for="simulation-case">Live case</label>
          <select id="simulation-case" v-model="simulationCase" :disabled="Boolean(simulation)">
            <option value="revival">Vega North · Revival</option>
            <option value="medicine">Ellis Ward · Mixed injuries</option>
          </select>
          <button type="button" class="simulation-trials" @click="openTriageTrials">Triage Trials</button>
        </div>
      </header>
      <div v-if="!triageFits" class="console-viewport-notice" role="status">
        <h2>This browser window is too small</h2>
        <p>Triage Training and Triage Trials use a desktop layout that mimics the in-game interface. Mobile play is unsupported.</p>
        <p>Open either simulator in a larger desktop browser window.</p>
      </div>
      <div v-else class="console-grid" :class="{ 'console-scanned': scannerOpen }">
        <MedicalScanner v-if="scannerOpen" class="console-scanner" :scenario="scannerCase" :stage="practicePatient || trialMode ? 'treat' : stage"
          :patient-name="patientName" :pain-managed="painManaged" :status="scanStatus"
          :surgery-operations="surgeryOperations" :medicine-log="medicineLog" :simulation-paused="Boolean((practicePatient || trialMode) && !simulationRunning)"
          @close="scannerOpen = false" />
        <PracticeInventory v-model:active-hand="activeHand" class="console-tools" :held="held" :inventory="inventory"
          :item-name="itemName" right-hand-first @select-hand="handleHandClick">
          <template #inventory>
            <MedicalInventory :worn="worn" :groups="inventoryGroups" :items="inventory" :holding="Boolean(activeItem)"
              :item-name="itemName" :item-count="itemCount" :containers="containerNames" :open="openContainers" :atlas-scale="atlasScale"
              @swap="swapInventory" @toggle="toggleContainer">
              <template #item="{ item }">
                <MedicalItemSprite :sprite="item?.sprite" :layers="item?.spriteLayers" :atlas-scale="atlasScale" :icon="toolIcons[toolKey(item)]" />
              </template>
            </MedicalInventory>
          </template>
          <template #before-hands>
            <MedicalGearSlots :slots="dockBeforeHands" :worn="worn" :containers="containerNames" :open="openContainers"
              :atlas-scale="atlasScale" @toggle="toggleContainer" />
          </template>
          <template #hand="{ item, side }">
            <span :title="itemName(item)" class="console-hand-content">
              <MedicalItemSprite v-if="item" :sprite="item.ready ? item.readySprite || item.sprite : item.sprite"
                :layers="item.spriteLayers" :atlas-scale="atlasScale" :icon="toolIcons[toolKey(item)]" />
              <span v-else aria-hidden="true">{{ side === 'left' ? 'L' : 'R' }}</span>
              <small v-if="item?.ready" class="console-hand-ready" aria-hidden="true">Ready</small>
              <small v-if="(runActive || item?.bottle) && itemCount(item) != null" class="console-hand-count" aria-hidden="true">{{ itemCount(item) }}</small>
            </span>
          </template>
          <template #after-hands>
            <MedicalGearSlots :slots="dockAfterHands" :worn="worn" :containers="containerNames" :open="openContainers"
              :atlas-scale="atlasScale" @toggle="toggleContainer" />
          </template>
        </PracticeInventory>
        <section class="console-action" :class="{ 'console-trial-action': trialMode }" aria-label="Patient controls">
          <aside v-if="freePractice && !trialMode" class="transfusion-guidance" aria-label="Blood pack guidance">
            <strong>Using a blood pack in game</strong>
            <span>Select a full compatible pack. Use the controls above the hand slots to choose <b>Inject</b>, set the amount and interval, then click the patient.</span>
            <small>This training simulation does not yet model blood pack transfers. Check the HF2 blood reading and bleeding after treatment in game.</small>
          </aside>
          <TriageTrialBoard v-if="trialMode" v-model:difficulty="difficulty" v-model:seed="trialSeed"
            :trial="trial" :selected="trialSelection" :share-url="trialShareUrl" :talking="talking" :emote="trialEmote"
            @select="selectTrialPatient" @auxclick="giveTrialOrder" @talk="submitTrialSpeech" @close-talk="talking = false" />
          <div v-if="!trialMode || (selectedTrialPatient && !trialFinished)" class="console-patient-position">
            <span v-if="reviveTimeRemaining" class="console-revive-timer" role="timer" aria-label="Revival time remaining">
              {{ formatSimulationTime(reviveTimeRemaining) }}
            </span>
            <button class="console-patient" type="button" aria-label="Use active item on patient" title="Patient"
              :class="{ 'console-patient-lying': scannedPatient ? scannedPatient.lying : scannerCase.patientStatus === 'Deceased' }"
              :disabled="!runActive && stage === 'complete' && activeTool !== 'scanner'" @click="useOnPatient">
              <span class="console-patient-cutout" aria-hidden="true" />
            </button>
          </div>
          <div v-if="runActive" class="console-simulation">
            <p v-if="!trialMode" class="simulation-clock">Game time <strong>{{ simulationTime }}</strong>
              <span v-if="!simulationRunning"> · Paused</span>
            </p>
            <div v-if="activeTreatment?.action" class="simulation-progress">
              <div class="simulation-progress-ring" role="progressbar" :aria-label="activeTreatment.action.label"
                :aria-valuenow="actionPercent" :aria-valuemin="0" :aria-valuemax="100"
                :style="{ '--action-fill': actionPercent + '%' }">
                <div class="simulation-progress-center">
                  <MedicalItemSprite v-if="activeTreatment.action.displayItem" :sprite="activeTreatment.action.displayItem.readySprite || activeTreatment.action.displayItem.sprite"
                    :layers="activeTreatment.action.displayItem.spriteLayers" :atlas-scale="atlasScale"
                    :icon="toolIcons[toolKey(activeTreatment.action.displayItem)]" />
                  <q-icon v-else name="medical_services" aria-hidden="true" />
                </div>
              </div>
              <span aria-hidden="true">{{ activeTreatment.action.label }}</span>
              <small v-if="trialMode">{{ activeTreatment.name }}</small>
            </div>
            <p v-if="feedback || scannedPatient?.message" class="simulation-message" role="status">{{ feedback || scannedPatient?.message }}</p>
          </div>
          <button v-if="canChangePosture" class="console-posture" type="button" @click="changePosture">
            {{ scannedPatient.lying ? 'Stand patient up' : 'Lay patient down' }}
          </button>
          <p v-if="(practicePatient || trialMode) && !runActive && feedback" class="simulation-message" role="status">{{ feedback }}</p>
          <template v-if="!trialMode && !simulation && stage === 'complete'">
            <q-btn v-if="caseIndex + 1 < activeDrill.cases.length" unelevated no-caps label="Next patient" @click="nextTargetingCase" />
            <q-btn v-else unelevated no-caps label="Start again" @click="startDrill(drillId)" />
          </template>
        </section>
        <p v-if="!trialMode && !simulation && !practicePatient" class="console-feedback" role="status">{{ feedback }}</p>
        <MedicalAimDoll class="console-aim" :selected="targetId" :selected-name="zoneName(targetId)"
          :locked="!runActive && stage === 'complete'" @select="selectZone" />
      </div>
      <div class="console-footer">
        <a class="console-exit" href="/medical">Back to Medical Reference</a>
        <a v-if="trialMode && triageFits" class="console-exit" href="/triage">Back to free practice</a>
        <SiteAttribution compact />
      </div>
    </section>
  </main>
  <main v-else class="medical-training">
    <header class="medical-header">
      <div>
        <h1>Medical Reference</h1>
        <p>Learn to read the HF2, target the right body part, and treat casualties in Gruntz.</p>
      </div>
      <q-btn flat no-caps href="/chemistry" icon="science" label="Chemistry Practice" />
    </header>

    <q-tabs v-model="section" align="left" no-caps active-color="positive" indicator-color="positive"
      aria-label="Medical reference sections" class="medical-tabs">
      <q-tab name="basic" label="Basic" />
      <q-tab name="reference" label="Medicines" />
      <q-tab name="effects" label="Effects" />
      <q-tab name="advanced" label="Advanced" />
      <q-tab name="triage" label="Triage" />
      <q-tab name="triage-notes" label="Triage notes" />
      <q-tab name="zones" label="Body zones" />
      <q-tab name="surgery" label="Surgery" />
    </q-tabs>

    <q-tab-panels v-model="section" class="medical-panels">
      <q-tab-panel name="basic" class="medical-lesson">
        <MedicalBasics />
      </q-tab-panel>
      <q-tab-panel name="reference" class="medical-lesson">
        <MedicalReference />
      </q-tab-panel>
      <q-tab-panel name="effects" class="medical-lesson">
        <MedicalEffects />
      </q-tab-panel>
      <q-tab-panel name="advanced" class="medical-lesson">
        <MedicalAdvanced />
      </q-tab-panel>

      <q-tab-panel name="triage-notes" class="medical-lesson">
          <section aria-labelledby="triage-title">
            <h2 id="triage-title">Assess the patient</h2>
            <ol class="medical-checklist">
              <li><strong>Get to cover</strong><span>Move the casualty out of danger when you can.</span></li>
              <li><strong>Check the HF2</strong><span>Read the status and Medical Advice, then find the affected zones.</span></li>
              <li><strong>Keep the scan open</strong><span>The open HF2 updates while you switch tools and treat.</span></li>
              <li><strong>Set your aim zone</strong><span>Match the scanner’s body part and side on the paper doll before using a limb-targeted item.</span></li>
              <li><strong>Check the organs</strong><span>Read Organ Damage alongside the vitals and Chemical Contents, especially if an overdose is flagged.</span></li>
              <li><strong>Treat urgent findings</strong><span>Watch for rising OXYGEN damage, falling blood level, and any active revive timer.</span></li>
              <li><strong>Check the live scan</strong><span>Confirm which flags cleared and what still needs treatment.</span></li>
            </ol>
          </section>
          <q-btn outline no-caps icon="my_location" label="Practice targeting" class="medical-targeting-start" @click="startTargeting" />
          <section class="medical-findings medical-targeting-case" aria-labelledby="medicine-first-title">
            <h2 id="medicine-first-title">Try medicine first</h2>
            <p>When the HF2 finding has a matching medicine, you can often start treating it faster than you can set up surgery. Check Chemical Contents before dosing and check the live readings before deciding to operate.</p>
            <dl class="medical-medicine-options">
              <div v-for="entry in medicineOptions" :key="entry.tool">
                <dt>{{ entry.condition }}</dt>
                <dd>
                  <strong>{{ entry.medicine }}</strong>
                  <span v-if="entry.operation">Surgical option · {{ entry.operation }}</span>
                  <span v-else>{{ entry.followUp }}</span>
                </dd>
              </div>
            </dl>
            <q-btn outline no-caps icon="medication" label="Practice medicine first" class="medical-targeting-start" @click="startMedicine" />
          </section>
          <MedicalOrganReview />
          <section class="medical-findings" aria-label="Scanner findings and treatments">
            <MedicalTreatment v-for="id in triageTopics" :key="id" :treatment="treatments[id]" :expanded="id === 'scan'">
              <MedicalBloodMatching v-if="id === 'blood'" practice />
            </MedicalTreatment>
          </section>
          <section class="medical-findings" aria-labelledby="examples-title">
            <h2 id="examples-title">Worked examples</h2>
            <MedicalTreatment v-for="example in examples" :key="example.title" :treatment="example" />
          </section>
      </q-tab-panel>

      <q-tab-panel name="zones" class="medical-lesson medical-zone-lesson">
        <section class="medical-zone-picker" aria-labelledby="zone-picker-title">
          <h2 id="zone-picker-title">Choose the affected zone</h2>
          <p>The paper doll here faces you. The patient’s right appears on your left. Match the written zone name on the in-game selector before using an item.</p>
          <div class="medical-zone-grid" role="group" aria-label="Patient body zones">
            <button v-for="zone in orderedZones" :key="zone.id" type="button" :aria-pressed="zone.id === zoneId"
              :class="{ 'medical-zone-midline': zone.column === 2 }"
              :style="{ gridColumn: zone.column, gridRow: zone.row }" @click="selectZone(zone.id)">
              {{ zone.label }}
            </button>
          </div>
        </section>
        <section class="medical-findings" aria-labelledby="zone-title">
          <h2 id="zone-title" aria-live="polite">{{ activeZone.label }}</h2>
          <MedicalTreatment v-for="(id, index) in activeZone.findings" :key="`${zoneId}-${id}`"
            :treatment="treatments[id]" :expanded="index === 0" />
        </section>
        <MedicalTreatment class="medical-targeting-instructions" :treatment="targetingLesson" expanded />
        <q-btn v-if="!targetingCase" outline no-caps icon="my_location" label="Practice targeting" class="medical-targeting-instructions medical-targeting-start" @click="startTargeting" />
      </q-tab-panel>

      <q-tab-panel name="surgery" class="medical-lesson">
        <section aria-labelledby="surgery-title">
          <h2 id="surgery-title">Follow the operation on the scanner</h2>
          <ol class="medical-checklist">
            <li><strong>Position the patient</strong><span>Work with the patient lying down. Use a surgical surface when available.</span></li>
            <li><strong>Check for a medicine option</strong><span>Coagulex, Imidazoline, and Alkysine can start treating their matching findings without setting up an operation.</span></li>
            <li><strong>Manage pain before operating</strong><span>A conscious patient can flinch in pain and cause the operation to fail. Check existing medication before giving pain relief.</span></li>
            <li><strong>Select the zone</strong><span>Expand the surgery row on the HF2, then set the same aim zone on the paper doll before using the tool. Eyes has its own operation zone.</span></li>
            <li><strong>Use the listed tool</strong><span>The operation depends on the zone, the tool you hold, and the state of the skin, vessels, or bone.</span></li>
            <li><strong>Finish and check the scan</strong><span>Close any opened bone before closing the skin. Confirm the operation and injury flags cleared.</span></li>
          </ol>
        </section>
        <section class="medical-findings" aria-label="Surgery procedures">
          <MedicalTreatment :treatment="surgeryPreparation" expanded />
          <MedicalTreatment :treatment="surgicalAccess" expanded />
          <MedicalTreatment v-for="id in surgeryTopics" :key="id" :treatment="treatments[id]" />
        </section>
      </q-tab-panel>
    </q-tab-panels>
  </main>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import MedicalAdvanced from './MedicalAdvanced.vue';
import MedicalAimDoll from './MedicalAimDoll.vue';
import MedicalBasics from './MedicalBasics.vue';
import MedicalBloodMatching from './MedicalBloodMatching.vue';
import MedicalGearSlots from './MedicalGearSlots.vue';
import MedicalInventory from './MedicalInventory.vue';
import MedicalItemSprite from './MedicalItemSprite.vue';
import MedicalOrganReview from './MedicalOrganReview.vue';
import MedicalReference from './MedicalReference.vue';
import MedicalEffects from './MedicalEffects.vue';
import MedicalScanner from './MedicalScanner.vue';
import MedicalTreatment from './MedicalTreatment.vue';
import TriageTrialBoard from './TriageTrialBoard.vue';
import { activeTrialTreatment, advanceTriageTrial, assignTrialCpr, createTriageTrial, currentTrialPatients, sendTrialPatient,
  trialDifficulties, trialDuration } from './triage-trials.js';
import PracticeInventory from './PracticeInventory.vue';
import SiteAttribution from './SiteAttribution.vue';
import { administerTrainingDose, advanceMedicalSimulation, createMedicalSimulation, formatSimulationTime, medicalSimulationScan,
  medicineTimeline, reviveSecondsRemaining, startTrainingAction, ticksPerSecond } from './medical-simulation.js';
import { bodyZones, medicalTools, medicineCases, numpadTargets, surgeryPreparation, surgeryTopics, targetingCases, targetingLesson, treatments, triageTopics } from './medical-training.js';

const drills = {
  targeting: { title: 'Targeting drill', cases: targetingCases, inventory: ['scanner', 'trauma', 'splint', 'retractor', 'tramadol', null] },
  medicine: { title: 'Medicine drill', cases: medicineCases, inventory: ['scanner', ...new Set(medicineCases.map(({ tool }) => tool)), null] },
};
const medicineOptions = medicineCases.filter(({ condition }) => condition);
const props = defineProps({ fullScreen: Boolean });
const triageViewport = props.fullScreen
  ? window.matchMedia('(orientation: portrait) and (max-width: 600px), (orientation: landscape) and (max-width: 1024px) and (max-height: 500px)')
  : null;
const triageFits = ref(!triageViewport?.matches);
let drillStarted = false;
const query = new URLSearchParams(location.search);
const exercise = query.get('exercise');
const trialMode = props.fullScreen && (query.get('mode') === 'trials' || query.get('preview') === 'trials');
const freePractice = props.fullScreen && !trialMode && exercise !== 'medicine' && exercise !== 'targeting';
const section = ref(props.fullScreen ? 'triage' : location.hash === '#advanced' ? 'advanced' : 'basic');
const zoneId = ref('chest');
const activeZone = computed(() => bodyZones.find(({ id }) => id === zoneId.value));
const orderedZones = [...bodyZones].sort((left, right) => left.row - right.row || left.column - right.column);
const zoneName = (id) => bodyZones.find((zone) => zone.id === id)?.label;
const caseIndex = ref(null);
const drillId = ref('targeting');
const activeDrill = computed(() => drills[drillId.value]);
const defaultTarget = 'chest';
const targetId = ref(defaultTarget);
const stage = ref('scan');
const scannerOpen = ref(false);
const painManaged = ref(false);
const feedback = ref(null);
const activeHand = ref('left');
const held = ref({ left: null, right: null });
const inventory = ref([]);
const activeItem = computed(() => held.value[activeHand.value]);
const kitGroups = ref([]);
const worn = ref({});
const openContainers = ref({});
const surgeryOperations = ref({});
const simulationRules = ref(null);
const simulation = ref(null);
const trial = ref(null);
const requestedDifficulty = query.get('difficulty');
const difficulty = ref(Object.hasOwn(trialDifficulties, requestedDifficulty) ? requestedDifficulty : 'easy');
const trialSeed = ref(query.get('seed')?.trim().slice(0, 64) || 'gruntz');
const trialSelection = ref(null);
const talking = ref(false);
const trialEmote = ref('');
const trialFinished = computed(() => Boolean(trial.value && trial.value.tick >= trialDuration));
const trialShareUrl = computed(() => '/triage?' + new URLSearchParams({
  mode: 'trials', difficulty: trial.value?.difficulty || difficulty.value, seed: trial.value?.seed || trialSeed.value,
}));
const runActive = computed(() => simulation.value || trial.value);
const selectedTrialPatient = computed(() => trial.value && currentTrialPatients(trial.value)
  .find(({ id, sentAt }) => id === trialSelection.value && sentAt === null));
const simulationCase = ref('revival');
const simulationSpeed = ref(1);
const simulationRunning = ref(false);
const practicePatient = computed(() => freePractice && simulationRules.value
  ? createMedicalSimulation(simulationCase.value, simulationRules.value) : null);
let frame = 0;
let lastFrame = 0;
let tickRemainder = 0;
const containerNames = computed(() => Object.fromEntries(kitGroups.value.map(({ slot, name }) => [slot, name])));
const inventoryGroups = computed(() => [
  ...kitGroups.value, ...Object.values(held.value).flatMap((item) => item?.bottle ? [item.bottle] : []),
]);
const dockBeforeHands = [
  { slot: 'Back', short: 'BACK', label: 'Back' },
  { slot: 'Id', short: 'ID', label: 'ID' },
  { slot: 'Belt', short: 'BELT', label: 'Belt' },
];
const dockAfterHands = [
  { slot: 'PocketLeft', short: 'PCH L', label: 'Left pouch' },
  { slot: 'PocketRight', short: 'PCH R', label: 'Right pouch' },
];
const atlasScale = ref(2);
let nurseInventory;
const toolBySlug = Object.fromEntries(Object.entries(medicalTools).filter(([, tool]) => tool.slug).map(([key, tool]) => [tool.slug, key]));
const pillTools = {
  'Obj.Item.ReagentContainer.Pill.Dexalin': 'dexalin',
  'Obj.Item.ReagentContainer.Pill.Tramadol': 'tramadol',
  'Obj.Item.ReagentContainer.Pill.Alkysine': 'alkysine',
  'Obj.Item.ReagentContainer.Pill.Antitox': 'dylovene',
};
const pillType = (item) => item?.parents?.find((id) => id.startsWith('Obj.Item.ReagentContainer.Pill.'));
const toolKey = (item) => {
  if (typeof item === 'string') return item;
  if (item?.bottle) return undefined;
  return item?.practiceMedicine || pillTools[pillType(item)] || toolBySlug[item?.slug];
};
const activeTool = computed(() => toolKey(activeItem.value));
const targetingCase = computed(() => activeDrill.value.cases[caseIndex.value]);
const scannedPatient = computed(() => trialMode ? selectedTrialPatient.value?.patient : simulation.value || practicePatient.value);
const activeTreatment = computed(() => trial.value ? activeTrialTreatment(trial.value) : simulation.value);
const scannerCase = computed(() => scannedPatient.value ? medicalSimulationScan(scannedPatient.value, simulationRules.value) : targetingCase.value);
const medicineLog = computed(() => scannedPatient.value ? medicineTimeline(scannedPatient.value, simulationRules.value) : null);
const simulationTime = computed(() => formatSimulationTime(Math.floor(simulation.value.tick / ticksPerSecond)));
const actionPercent = computed(() => {
  const { tick, action } = activeTreatment.value;
  return Math.round(100 * (action.ticks - (action.due - tick)) / action.ticks);
});
const reviveTimeRemaining = computed(() => reviveSecondsRemaining(scannedPatient.value));
const canChangePosture = computed(() => Boolean(scannedPatient.value && !activeTreatment.value?.action
  && !scannerCase.value.patientStatus && (!runActive.value || simulationRunning.value)));
const patientNames = ['Vega North', 'Ellis Ward', 'Mara Venn', 'Remy Quill', 'Ari Stone', 'Casey Vale', 'Riley Pike'];
const patientName = computed(() => scannedPatient.value?.name || targetingCase.value.patientName || patientNames[caseIndex.value]);
const scanStatus = computed(() => practicePatient.value || trialMode ? (simulationRunning.value ? 'Live simulation' : runActive.value ? 'Simulation paused' : 'Ready') : ({
  scan: 'Awaiting scan', treat: 'Live scan', complete: 'Live scan updated',
})[stage.value]);
const toolIcons = { scanner: 'monitor_heart', trauma: 'medical_services', splint: 'straighten', retractor: 'construction',
  tramadol: 'vaccines', coagulex: 'vaccines' };
function itemName(item) {
  const name = item?.name || medicalTools[item]?.name || 'Empty';
  if (item?.charges != null) return `${name} (${item.ready ? 'ready, ' : ''}${item.charges} charges)`;
  if (!runActive.value) return name;
  const count = itemCount(item);
  if (item?.trainingDose && !item.trainingDose.oral) return `${name} (${count} doses)`;
  if (item?.trainingDose?.oral) return `${name} (${item.trainingDose.amount / 100} U)`;
  return name;
}
function itemCount(item) {
  if (item?.bottle) return item.bottle.indexes.filter((index) => inventory.value[index]).length;
  if (scannedPatient.value) {
    const dose = item?.trainingDose;
    if (dose && !dose.oral) return dose.transfer > 0 ? Math.ceil(dose.amount / dose.transfer) : 0;
    return item?.medical?.count ?? item?.surgeryStack ?? item?.charges ?? item?.count;
  }
  return item?.count;
}

function setTargetingCase(index) {
  caseIndex.value = index;
  targetId.value = defaultTarget;
  stage.value = 'scan';
  scannerOpen.value = false;
  painManaged.value = false;
  feedback.value = null;
}

const startTargeting = () => location.assign('/triage?exercise=targeting');
const startMedicine = () => location.assign('/triage?exercise=medicine');
const openTriageTrials = () => location.assign('/triage?mode=trials');

watch(section, (current) => {
  if (props.fullScreen) return;
  if (current === 'triage') {
    location.assign('/triage');
  } else if (current === 'advanced' || location.hash === '#advanced') {
    history.replaceState(history.state, '', location.pathname + location.search + (current === 'advanced' ? '#advanced' : ''));
  }
});

function updateTriageViewport({ matches }) {
  triageFits.value = !matches;
  if (matches) {
    pauseSimulation();
  } else if (!drillStarted) {
    drillStarted = true;
    void startDrill(exercise === 'medicine' ? 'medicine' : 'targeting', freePractice || trialMode);
  }
}

onMounted(() => {
  if (props.fullScreen) {
    document.title = trialMode ? 'Triage Trials | Gruntz Mapper' : 'Triage Training | Gruntz Mapper';
    window.addEventListener('keydown', handleTriageShortcut);
    document.addEventListener('visibilitychange', pauseHiddenSimulation);
    triageViewport.addEventListener('change', updateTriageViewport);
    updateTriageViewport(triageViewport);
  }
});

onUnmounted(() => {
  if (props.fullScreen) {
    triageViewport.removeEventListener('change', updateTriageViewport);
    window.removeEventListener('keydown', handleTriageShortcut);
    document.removeEventListener('visibilitychange', pauseHiddenSimulation);
    pauseSimulation();
  }
});

async function startDrill(id, live = false) {
  nurseInventory ??= fetch('/api/medical-inventory.json').then((response) => response.ok ? response.json() : null).catch(() => null);
  const data = await nurseInventory;
  drillId.value = id;
  activeHand.value = 'left';
  held.value = { left: null, right: null };
  worn.value = data?.worn || {};
  simulationRules.value = data?.simulationRules ? { ...data.simulationRules, surgeryOperations: data.surgeryOperations } : null;
  const groups = data?.groups?.length
    ? [...data.groups, ...(id === 'medicine' ? [{ slot: 'supplies', name: 'Lesson supplies', items: data.lessonSupplies }] : []),
      ...(live && data.simulationSupplies?.length ? [{ slot: 'supplies', name: 'Simulation medicines', items: data.simulationSupplies }] : [])]
    : [{ slot: 'Belt', name: 'Field kit', items: activeDrill.value.inventory }];
  const slots = [];
  function allocateSlots({ slot, name, items, rules }) {
    const start = slots.length;
    const size = Math.max(items.length, rules?.slots || rules?.space || Math.ceil(items.length / 7) * 7);
    slots.push(...items.map((item) => structuredClone(item)), ...Array(size - items.length).fill(null));
    return { slot, name, rules, indexes: Array.from({ length: size }, (_, index) => start + index) };
  }
  kitGroups.value = groups.map(allocateSlots);
  slots.slice().forEach((item, index) => {
    if (!item?.bottle) return;
    slots[index] = { ...item, bottle: allocateSlots({ ...item.bottle, slot: `pillBottle-${index}`, name: item.name }) };
  });
  openContainers.value = Object.fromEntries(kitGroups.value.map(({ slot }) => [slot, !['Id', 'Back', 'Head', 'Suit'].includes(slot)]));
  atlasScale.value = data?.atlasScale || 2;
  surgeryOperations.value = data?.surgeryOperations || {};
  inventory.value = slots;
  setTargetingCase(0);
}

function advanceSimulationFrame(now) {
  const elapsed = now - lastFrame;
  lastFrame = now;
  const elapsedTicks = elapsed * ticksPerSecond * simulationSpeed.value / 1000 + tickRemainder;
  const ticks = Math.floor(elapsedTicks);
  tickRemainder = elapsedTicks - ticks;
  if (ticks > 0) {
    const previousMessage = scannedPatient.value?.message;
    if (trial.value) {
      advanceTriageTrial(trial.value, simulationRules.value, ticks);
      if (trialFinished.value) {
        simulationRunning.value = false;
        cancelAnimationFrame(frame);
        talking.value = false;
      }
    } else {
      advanceMedicalSimulation(simulation.value, simulationRules.value, ticks);
    }
    if (scannedPatient.value?.message !== previousMessage) feedback.value = null;
  }
}

function animateSimulation(now) {
  if (!simulationRunning.value) return;
  advanceSimulationFrame(now);
  if (simulationRunning.value) frame = requestAnimationFrame(animateSimulation);
}

function resumeSimulation() {
  if (simulationRunning.value || !runActive.value || trialFinished.value) return;
  simulationRunning.value = true;
  lastFrame = performance.now();
  frame = requestAnimationFrame(animateSimulation);
}

function pauseSimulation() {
  if (!simulationRunning.value) return;
  advanceSimulationFrame(Math.max(lastFrame, performance.now()));
  simulationRunning.value = false;
  cancelAnimationFrame(frame);
}

function pauseHiddenSimulation() {
  if (document.hidden) pauseSimulation();
}

function setSimulationSpeed(speed) {
  if (simulationRunning.value) advanceSimulationFrame(Math.max(lastFrame, performance.now()));
  simulationSpeed.value = speed;
}

function playSimulation(speed) {
  setSimulationSpeed(speed);
  if (runActive.value) resumeSimulation();
  else if (trialMode && simulationRules.value) {
    if (!trialSeed.value) {
      report('Enter a seed to start the trial.');
      return;
    }
    trial.value = createTriageTrial(difficulty.value, trialSeed.value, simulationRules.value);
    trialSelection.value = trial.value.roster[0].id;
    scannerOpen.value = true;
    tickRemainder = 0;
    history.replaceState(history.state, '', trialShareUrl.value);
    resumeSimulation();
  } else if (practicePatient.value) beginRun(createMedicalSimulation(simulationCase.value, simulationRules.value));
}

function beginRun(patient) {
  simulation.value = patient;
  scannerOpen.value = true;
  tickRemainder = 0;
  resumeSimulation();
}

function stopSimulation() {
  pauseSimulation();
  simulation.value = null;
  trial.value = null;
  trialSelection.value = null;
  talking.value = false;
  trialEmote.value = '';
  void startDrill('targeting', true);
}

function selectZone(id) {
  if (section.value === 'zones') {
    zoneId.value = id;
  } else if (stage.value === 'scan' || stage.value === 'treat') {
    targetId.value = id;
    feedback.value = null;
  }
}

function toggleContainer(slot) {
  openContainers.value[slot] = !openContainers.value[slot];
}

const itemSizes = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Massive'];
const quickStoreOrder = ['PocketRight', 'PocketLeft', 'Uniform', 'Belt', 'Suit', 'Head', 'Back'];

function canStoreItem(item, { rules, indexes }, index) {
  if (!item) return true;
  if (item.ready) return false;
  if (!rules) return true;
  const matches = (types) => types.some((type) => item.parents?.some((id) => id === type || id.startsWith(type + '.')));
  if (matches(rules.rejects) || (rules.accepts.length && !matches(rules.accepts) && !matches(rules.oversize))) return false;
  if (rules.maxSize && itemSizes.indexOf(item.size) > itemSizes.indexOf(rules.maxSize) && !matches(rules.oversize)) return false;
  const spaceUsed = indexes.reduce((sum, other) => sum + (other === index ? 0 : inventory.value[other]?.storageCost || 0), 0);
  return !rules.space || spaceUsed + item.storageCost <= rules.space;
}

function drawPill(bottle, preferredHand) {
  const index = bottle.indexes.find((index) => pillType(inventory.value[index]));
  const hand = [preferredHand, preferredHand === 'left' ? 'right' : 'left'].find((side) => !held.value[side]);
  if (index === undefined || !hand) {
    report(index === undefined ? 'No pills in the bottle.' : 'Free a hand before drawing a pill.');
    return;
  }
  held.value[hand] = inventory.value[index];
  inventory.value[index] = null;
  activeHand.value = hand;
  feedback.value = null;
}

function handleHandClick(side, event) {
  const item = held.value[side];
  if ((practicePatient.value || trialMode) && toolKey(item) === 'defib' && activeHand.value === side) {
    if (!item.charges) {
      report('The defibrillator is out of charges.');
      return;
    }
    if (activeTreatment.value?.action?.defibrillator === item) return;
    item.ready = !item.ready;
    report(item.ready ? 'Defibrillator ready. Click the patient to use it.' : 'Defibrillator secured.');
    return;
  }
  const bottle = item?.bottle;
  if (!bottle) return;
  if (event.altKey) {
    event.preventDefault();
    drawPill(bottle, side === 'left' ? 'right' : 'left');
  } else {
    toggleContainer(bottle.slot);
  }
}

function swapInventory(group, index, event) {
  const bottle = inventory.value[index]?.bottle;
  if (event.altKey && bottle) {
    event.preventDefault();
    drawPill(bottle, activeHand.value);
    return;
  }
  const selected = activeHand.value;
  const hand = held.value[selected]?.bottle?.slot === group.slot
    ? (selected === 'left' ? 'right' : 'left') : selected;
  if (!inventory.value[index] && !held.value[hand]) return;
  if (held.value[hand]?.ready) {
    report('Click the held defibrillator to secure it before storing.');
    return;
  }
  if (!canStoreItem(held.value[hand], group, index)) {
    report(`${itemName(held.value[hand])} cannot go in the ${group.name}.`);
    return;
  }
  if (held.value[hand]?.bottle) openContainers.value[held.value[hand].bottle.slot] = false;
  [inventory.value[index], held.value[hand]] = [held.value[hand], inventory.value[index]];
  activeHand.value = hand;
  feedback.value = null;
}

function handleTriageShortcut(event) {
  if (!triageFits.value || event.defaultPrevented || event.repeat
    || event.ctrlKey || event.altKey || event.metaKey
    || event.target.closest?.('input, textarea, select, [contenteditable]')) return;
  const targets = numpadTargets[event.code];
  if (targets) {
    const [primary, secondary = primary] = targets;
    event.preventDefault();
    selectZone(targetId.value === primary ? secondary : primary);
    return;
  }
  const key = event.key.toLowerCase();
  if (key === 't' && trial.value && !trialFinished.value) {
    event.preventDefault();
    talking.value = true;
  } else if (key === 'x') {
    event.preventDefault();
    activeHand.value = activeHand.value === 'left' ? 'right' : 'left';
  } else if (key === 'e' && activeItem.value) {
    event.preventDefault();
    storeActiveItem();
  }
}

function storeActiveItem() {
  const item = activeItem.value;
  if (item.ready) {
    report('Click the held defibrillator to secure it before storing.');
    return;
  }
  for (const slot of quickStoreOrder) {
    const group = kitGroups.value.find((container) => container.slot === slot);
    const index = group?.indexes.find((index) => !inventory.value[index] && canStoreItem(item, group, index));
    if (index === undefined) continue;
    inventory.value[index] = item;
    if (item.bottle) openContainers.value[item.bottle.slot] = false;
    held.value[activeHand.value] = null;
    report(`Stored ${itemName(item)} in ${group.name}.`);
    return;
  }
  report(`No compatible storage space for ${itemName(item)}.`);
}

function report(text) {
  feedback.value = text;
}

function useOnPatient() {
  const step = stage.value;
  if (activeTool.value === 'scanner') {
    scannerOpen.value = true;
    if (practicePatient.value || trialMode) return;
    if (step === 'scan') {
      stage.value = 'treat';
      report('Scan started. Keep the HF2 open while you equip and use the treatment tool.');
    } else {
      report('Review the live HF2 readings and equip the treatment tool.');
    }
    return;
  }
  if (practicePatient.value || trialMode) {
    const item = activeItem.value;
    if (!item?.trainingDose) {
      startLiveAction(item ? activeTool.value : 'cpr');
      return;
    }
    const patient = patientForTreatment();
    if (!patient) return;
    const result = administerTrainingDose(patient, item, simulationRules.value);
    if (result.amount) {
      if (!runActive.value) beginRun(patient);
      if (item.trainingDose.oral) held.value[activeHand.value] = null;
      else held.value[activeHand.value] = { ...item, trainingDose: { ...item.trainingDose, amount: item.trainingDose.amount - result.amount } };
    }
    report(result.message);
    return;
  }
  if (step === 'scan') {
    report('Select the hand holding the HF2 health analyzer, or take it from inventory.');
    return;
  }
  const { zone, tool, painRelief, feedback: targetingFeedback } = targetingCase.value;
  if (painRelief && activeTool.value === painRelief) {
    if (painManaged.value) {
      report('The patient already has pain relief on board. Switch to the surgical tool.');
    } else {
      painManaged.value = true;
      if (pillType(activeItem.value)) held.value[activeHand.value] = null;
      report('Pain relief given. Equip the surgical tool and confirm the aim zone.');
    }
    return;
  }
  if (activeTool.value !== tool) {
    const requiredItem = inventory.value.find((item) => toolKey(item) === tool);
    report(`Your active hand holds ${activeItem.value ? itemName(activeItem.value) : 'nothing'}. Equip ${itemName(requiredItem || tool)} for this step.`);
    return;
  }
  if (zone && targetId.value !== zone) {
    report(`You selected ${zoneName(targetId.value)}. Match the exact body part and side, then try again.`);
    return;
  }
  if (painRelief && !painManaged.value) {
    report('The conscious patient flinched in pain and the operation failed. Manage pain before retrying.');
    return;
  }
  stage.value = 'complete';
  if (pillType(activeItem.value)) held.value[activeHand.value] = null;
  report(`Correct. ${targetingFeedback} Check the updated HF2 reading.`);
}

function startLiveAction(kind) {
  const patient = patientForTreatment();
  if (!patient) return;
  const item = activeItem.value;
  const result = startTrainingAction(patient, simulationRules.value, kind, targetId.value, item);
  if (result.started) {
    if (!runActive.value) beginRun(patient);
    if (patient.action) patient.action.displayItem = item;
    if (result.fieldTreatment) {
      const count = item.medical.count - 1;
      const sharedStack = item.surgeryStack == null ? {} : { surgeryStack: count };
      held.value[activeHand.value] = count ? { ...item, ...sharedStack, medical: { ...item.medical, count } } : null;
    }
  }
  report(result.started && patient.action ? null : result.message);
}

function changePosture() {
  const patient = patientForTreatment();
  if (!patient) return;
  patient.lying = !patient.lying;
  if (!runActive.value) beginRun(patient);
  report(patient.lying ? 'Patient is lying down.' : 'Patient is standing.');
}

function patientForTreatment() {
  if (trialMode && (!trial.value || trialFinished.value || !selectedTrialPatient.value)) return null;
  if (!runActive.value) return createMedicalSimulation(simulationCase.value, simulationRules.value);
  if (!simulationRunning.value) {
    report('Resume the simulation to treat.');
    return null;
  }
  advanceSimulationFrame(Math.max(lastFrame, performance.now()));
  if (activeTreatment.value?.action) {
    report('Finish the active treatment first.');
    return null;
  }
  return trialFinished.value ? null : scannedPatient.value;
}

function submitTrialSpeech(phrase) {
  const words = phrase.trim().toLowerCase().replace(/\s+/g, ' ');
  const emote = words === 'ok' ? 'good to go' : words;
  talking.value = false;
  if (emote !== 'cpr' && emote !== 'good to go') {
    trialEmote.value = '';
    report('Use “cpr”, “good to go”, or “ok” for a trial order.');
    return;
  }
  trialEmote.value = emote;
  report(emote === 'cpr' ? 'Shift+middle-click the patient who needs CPR.' : 'Shift+middle-click a conscious patient to send them to the frontline.');
}

function advanceBeforeTrialOrder() {
  if (!simulationRunning.value) {
    report('Resume the trial to give an order.');
    return false;
  }
  advanceSimulationFrame(Math.max(lastFrame, performance.now()));
  return !trialFinished.value;
}

function selectTrialPatient(entry) {
  trialSelection.value = entry.id;
  scannerOpen.value = true;
  feedback.value = null;
}

function giveTrialOrder(entry, event) {
  if (!event.shiftKey || !trialEmote.value || !advanceBeforeTrialOrder()) return;
  if (trialEmote.value === 'cpr') {
    report(assignTrialCpr(trial.value, entry, selectedTrialPatient.value).message);
    return;
  }
  report(sendTrialPatient(trial.value, entry).message);
  if (entry.sentAt !== null && trialSelection.value === entry.id) {
    const next = currentTrialPatients(trial.value).find(({ sentAt }) => sentAt === null);
    trialSelection.value = next?.id;
    if (!next) scannerOpen.value = false;
  }
}

function nextTargetingCase() {
  setTargetingCase(caseIndex.value + 1);
}

const surgicalAccess = {
  title: 'Open and close a surgical site', cue: 'Skin, vessel, and bone states',
  tools: ['scalpel', 'retractor', 'hemostat', 'line', 'cautery'],
  steps: [
    'A scalpel starts Incise Skin on an unopened zone. A retractor follows with Retract Skin. When the scan shows vessels unclamped, use the hemostat for Clamp Vessels.',
    'Some operations, including chest organ repair and Brain Repair, require open bone. Follow the scanner’s bone operations. A zone already broken can offer a different opening step.',
    'After the repair, close opened bone and mend any sawn bone shown on the scan. Use the offered skin closure operation and check the live scan.',
  ],
};

const examples = [
  {
    title: 'Left leg with two flags', cue: 'Left leg: BLEEDING and BROKEN',
    steps: [
      'Select Left leg and use gauze or a trauma kit for the external bleeding.',
      'Splint the left leg, then follow the FRACTURE guidance for Osteracil or use the bone repair route. Check the live scan for both flags.',
    ],
  },
  {
    title: 'Bandaged patient still losing blood', cue: 'Chest: BANDAGED and IB',
    steps: [
      'The external wound is bandaged. The IB finding still needs Coagulex or Internal Bleeding Repair on the Chest zone.',
      'Check the blood trend and the Chest row again after treating the internal bleed.',
    ],
  },
  {
    title: 'Deceased patient with a revive window', cue: 'Medical Advice: REVIVAL POSSIBLE',
    steps: [
      'The first scan shows 160% BRUTE and 45% BURN. Together that is 205%. Target a brute-damaged zone with surgical line and stitch it first. CPR can buy time while you work.',
      'On the next scan, 150% BRUTE plus 45% BURN is 195%. That is below the conservative 200% treatment target. Check toxin damage and the other revive blockers too.',
      'At 195% combined damage, the HF2 still shows critical blood. Control any ongoing bleeding, start a compatible transfusion, and check that blood is recovering.',
      'Check the live scan for blood level, the revive window, and any other blockers before using the defibrillator. Check blood again after the patient returns unconscious.',
    ],
  },
  {
    title: 'Marine found after the revive window', cue: 'Medical Advice · GONE FOREVER',
    steps: [
      'The marine died over five minutes ago and no CPR extended the timer. Scroll to Medical Advice at the bottom of the HF2.',
      'The scan reads GONE FOREVER // NO TREATMENT POSSIBLE. Move on to other casualties.',
    ],
  },
  {
    title: 'Replace a missing right hand', cue: 'Recipient HF2 · Right hand missing',
    steps: [
      'Find a deceased human donor such as a PAVN soldier with an intact Right hand. Aim at Right hand on the donor, open that zone, and use the circular saw for Amputation.',
      'Once the recipient’s Right hand stump is prepared, hold the donor hand in the active hand. Aim at Right hand on the recipient and use Reattach Right Hand.',
      'Check the hand on the open HF2. Any injuries it had on the donor still need attention.',
    ],
  },
];
</script>

<style scoped>
.transfusion-guidance { display:grid; gap:4px; width:min(100%,260px); padding:8px; color:var(--console-ink); background:#20372d; border:1px solid #6cae83; border-radius:4px; font-size:.72rem; line-height:1.35; }
.transfusion-guidance strong { color:#d5ffe0; font-size:.78rem; }
.transfusion-guidance small { color:#e2cf9e; font-size:.68rem; }
.medical-training { display:grid; grid-template-columns:minmax(0,1fr); gap:var(--space-4); max-width:940px; margin-inline:auto; }
.medical-header { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:var(--space-3); }
.medical-training h1,.medical-training h2,.medical-training p { margin:0; }
.medical-training h1 { font-size:clamp(1.75rem,5vw,2.5rem); line-height:1.15; }
.medical-training h2 { font-size:1.25rem; line-height:1.3; }
.medical-training p,.medical-checklist span { color:var(--color-text-soft); }
.medical-training :deep(a:not(.q-btn)) { color:var(--color-positive-outline); text-decoration:underline; text-underline-offset:.18em; }
.medical-training :deep(a:not(.q-btn):hover) { color:var(--color-text-primary); }
.medical-training :deep(a:not(.q-btn):focus-visible) { outline:2px solid var(--color-positive-outline); outline-offset:3px; }
.medical-header p,.medical-zone-picker p { margin-top:var(--space-1); }
.medical-tabs { border-bottom:1px solid var(--color-border-divider); }
.medical-tabs :deep(.q-tab) { min-height:var(--height-toolbar); padding-inline:var(--space-3); }
.medical-panels { background:transparent; }
.medical-lesson { display:grid; gap:var(--space-4); padding:0; }
.medical-checklist { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:var(--space-2); list-style:none; counter-reset:medical-step; padding:0; margin:var(--space-3) 0 0; }
.medical-checklist li { display:grid; grid-template-columns:auto minmax(0,1fr); gap:var(--space-1) var(--space-2); padding:var(--space-3); background:var(--color-surface-control); border-radius:var(--radius-control); counter-increment:medical-step; }
.medical-checklist li::before { content:counter(medical-step); grid-row:span 2; color:var(--color-positive-outline); font-weight:700; }
.medical-checklist strong,.medical-checklist span { grid-column:2; }
.medical-findings { display:grid; gap:var(--space-2); align-content:start; }
.medical-medicine-options { display:grid; gap:var(--space-2); grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr)); margin:var(--space-1) 0; }
.medical-medicine-options > div { padding:var(--space-2); background:var(--color-surface-control); border-radius:var(--radius-control); }
.medical-medicine-options dt { color:var(--color-text-soft); }
.medical-medicine-options dd { margin:0; }
.medical-medicine-options strong { display:block; color:var(--color-positive-outline); }
.medical-medicine-options span { display:block; margin-top:var(--space-1); color:var(--color-text-soft); font-size:.875rem; }
.medical-targeting-start { justify-self:start; }
.medical-zone-lesson { grid-template-columns:minmax(290px,.9fr) minmax(0,1.4fr); }
.medical-targeting-instructions { grid-column:1 / -1; }
.medical-targeting-case { align-self:start; padding:var(--space-3); border:1px solid var(--color-border-subtle); border-radius:var(--radius-control); background:var(--color-surface-card); }
.medical-zone-picker { align-self:start; padding:var(--space-3); border:1px solid var(--color-border-subtle); border-radius:var(--radius-control); background:var(--color-surface-panel); }
.medical-zone-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:var(--space-2); margin-top:var(--space-4); }
.medical-zone-grid button { min-height:var(--height-toolbar); padding:var(--space-1); color:var(--color-text-primary); background:var(--color-surface-control); border:1px solid var(--color-border-control); border-radius:var(--radius-control); cursor:pointer; }
.medical-zone-grid .medical-zone-midline { border-color:var(--color-positive-selected); }
.medical-zone-grid button:focus-visible { outline:2px solid var(--color-positive-outline); }
.medical-zone-grid button[aria-pressed='true'] { color:var(--color-on-positive); background:var(--color-positive); border-color:var(--color-positive); font-weight:700; }
@media (max-width:680px) { .medical-zone-lesson { grid-template-columns:1fr; } }
@media (max-width:470px) { .medical-checklist { grid-template-columns:1fr; } }
</style>

<style scoped src="./css/medical-console.css"></style>
