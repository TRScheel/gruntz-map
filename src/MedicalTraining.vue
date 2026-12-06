<template>
  <main class="medical-training">
    <header class="medical-header">
      <div>
        <h1>Medical Training</h1>
        <p>Learn to read the HF2, target the right body part, and treat casualties in Gruntz.</p>
      </div>
      <q-btn flat no-caps href="/chemistry" icon="science" label="Chemistry Practice" />
    </header>

    <q-tabs v-model="section" align="left" no-caps active-color="positive" indicator-color="positive"
      aria-label="Medical training lessons" class="medical-tabs">
      <q-tab name="triage" label="Triage" />
      <q-tab name="zones" label="Body zones" />
      <q-tab name="surgery" label="Surgery" />
    </q-tabs>

    <q-tab-panels v-model="section" class="medical-panels">
      <q-tab-panel name="triage" class="medical-lesson">
        <section aria-labelledby="triage-title">
          <h2 id="triage-title">Assess the patient</h2>
          <ol class="medical-checklist">
            <li><strong>Get to cover</strong><span>Move the casualty out of danger when you can.</span></li>
            <li><strong>Check the HF2</strong><span>Read the status and Medical Advice, then find the affected zones.</span></li>
            <li><strong>Set your aim zone</strong><span>Match the scanner’s body part and side on the paper doll before using a limb-targeted item.</span></li>
            <li><strong>Check the organs</strong><span>Read Organ Damage alongside the vitals and Chemical Contents, especially if an overdose is flagged.</span></li>
            <li><strong>Treat urgent findings</strong><span>Watch for rising OXYGEN damage, falling blood level, and any active revive timer.</span></li>
            <li><strong>Rescan</strong><span>Confirm which flags cleared and what still needs treatment.</span></li>
          </ol>
        </section>
        <q-btn outline no-caps icon="my_location" label="Practice targeting" class="medical-targeting-start" @click="startTargeting" />
        <section class="medical-findings medical-targeting-case" aria-labelledby="medicine-first-title">
          <h2 id="medicine-first-title">Try medicine first</h2>
          <p>When the HF2 finding has a matching medicine, you can often start treating it faster than you can set up surgery. Check Chemical Contents before dosing and rescan before deciding to operate.</p>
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
            <MedicalBloodMatching v-if="id === 'blood'" />
          </MedicalTreatment>
        </section>
        <section class="medical-findings" aria-labelledby="examples-title">
          <h2 id="examples-title">Worked examples</h2>
          <MedicalTreatment v-for="example in examples" :key="example.title" :treatment="example" />
        </section>
      </q-tab-panel>

      <q-tab-panel name="zones" class="medical-lesson medical-zone-lesson">
        <section v-if="targetingCase" class="medical-targeting-case medical-targeting-instructions" aria-labelledby="targeting-case-title">
          <h2 id="targeting-case-title" ref="targetingTitle" tabindex="-1">{{ activeDrill.title }} {{ caseIndex + 1 }} of {{ activeDrill.cases.length }}</h2>
          <p v-if="stage === 'scan'">Take the HF2 from inventory and use it on the patient to see the finding. Tools act from the active hand.</p>
          <template v-else>
            <p>{{ stage === 'complete' ? targetingCase.rescan : targetingCase.finding }}</p>
            <p v-if="targetingCase.painRelief && stage !== 'complete'">{{ painManaged ? 'Pain relief is on board.' : 'No pain medicine on board.' }}</p>
            <p v-if="stage === 'treat'">{{ targetingCase.task || 'Choose the medicine that matches the scan.' }}</p>
            <p v-if="!targetingCase.zone && stage === 'rescan'">Switch to the HF2 for the follow-up scan. This drill skips the wait for medicine to take effect.</p>
          </template>
        </section>
        <PracticeInventory v-if="targetingCase" v-model:active-hand="activeHand" class="medical-targeting-instructions"
          :held="held" :inventory="inventory" :item-name="itemName" can-pass @swap="swapInventory" @pass="passTool" />
        <section v-if="!targetingCase || targetingCase.zone" class="medical-zone-picker" aria-labelledby="zone-picker-title">
          <h2 id="zone-picker-title">Choose the affected zone</h2>
          <p>The paper doll here faces you. The patient’s right appears on your left. Match the written zone name on the in-game selector before using an item.</p>
          <div class="medical-zone-grid" role="group" aria-label="Patient body zones">
            <button v-for="zone in orderedZones" :key="zone.id" type="button" :aria-pressed="zone.id === selectedZoneId"
              :class="{ 'medical-zone-midline': zone.column === 2 }"
              :style="{ gridColumn: zone.column, gridRow: zone.row }" @click="selectZone(zone.id)">
              {{ zone.label }}
            </button>
          </div>
        </section>
        <section v-if="targetingCase" class="medical-findings medical-targeting-case" :class="{ 'medical-targeting-instructions': !targetingCase.zone }"
          aria-labelledby="aim-zone-title">
          <h2 id="aim-zone-title">Use a tool on the patient</h2>
          <dl class="medical-target-name">
            <div><dt>Active item</dt><dd>{{ itemName(activeTool) }}</dd></div>
            <div v-if="targetingCase.zone"><dt>Aim zone</dt><dd>{{ zoneName(targetId) || 'Choose a body part' }}</dd></div>
          </dl>
          <p v-if="feedback" role="status" class="medical-target-feedback" :class="{ 'medical-target-correct': feedback.success }">{{ feedback.text }}</p>
          <div class="medical-target-actions">
            <q-btn v-if="stage !== 'complete'" color="positive" unelevated no-caps label="Use on patient" @click="useOnPatient" />
            <q-btn v-else color="positive" unelevated no-caps :label="caseIndex + 1 === activeDrill.cases.length ? 'Finish drill' : 'Next case'" @click="nextTargetingCase" />
            <q-btn flat no-caps label="End drill" @click="setTargetingCase(null)" />
          </div>
        </section>
        <section v-else class="medical-findings" aria-labelledby="zone-title">
          <h2 id="zone-title" aria-live="polite">{{ activeZone.label }}</h2>
          <MedicalTreatment v-for="(id, index) in activeZone.findings" :key="`${zoneId}-${id}`"
            :treatment="treatments[id]" :expanded="index === 0" />
        </section>
        <MedicalTreatment v-if="!targetingCase" class="medical-targeting-instructions" :treatment="targetingLesson" expanded />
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
            <li><strong>Finish and rescan</strong><span>Close any opened bone before closing the skin. Confirm the operation and injury flags cleared.</span></li>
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
import { computed, nextTick, ref } from 'vue';
import MedicalBloodMatching from './MedicalBloodMatching.vue';
import MedicalOrganReview from './MedicalOrganReview.vue';
import MedicalTreatment from './MedicalTreatment.vue';
import PracticeInventory from './PracticeInventory.vue';
import { bodyZones, medicalTools, medicineCases, surgeryPreparation, surgeryTopics, targetingCases, targetingLesson, treatments, triageTopics } from './medical-training.js';

const drills = {
  targeting: { title: 'Targeting drill', cases: targetingCases, inventory: ['scanner', 'trauma', 'splint', 'retractor', 'tramadol', null] },
  medicine: { title: 'Medicine drill', cases: medicineCases, inventory: ['scanner', ...new Set(medicineCases.map(({ tool }) => tool)), null] },
};
const medicineOptions = medicineCases.filter(({ condition }) => condition);
const section = ref('triage');
const zoneId = ref('chest');
const activeZone = computed(() => bodyZones.find(({ id }) => id === zoneId.value));
const orderedZones = [...bodyZones].sort((left, right) => left.row - right.row || left.column - right.column);
const zoneName = (id) => bodyZones.find((zone) => zone.id === id)?.label;
const caseIndex = ref(null);
const drillId = ref('targeting');
const activeDrill = computed(() => drills[drillId.value]);
const targetingTitle = ref(null);
const targetId = ref('');
const stage = ref('scan');
const painManaged = ref(false);
const feedback = ref(null);
const activeHand = ref('left');
const held = ref({ left: null, right: null });
const inventory = ref([]);
const activeTool = computed(() => held.value[activeHand.value]);
const targetingCase = computed(() => activeDrill.value.cases[caseIndex.value]);
const selectedZoneId = computed(() => targetingCase.value ? targetId.value : zoneId.value);
const itemName = (id) => medicalTools[id]?.name || 'Empty';

function setTargetingCase(index) {
  caseIndex.value = index;
  targetId.value = '';
  stage.value = 'scan';
  painManaged.value = false;
  feedback.value = null;
}

const startTargeting = () => startDrill('targeting');
const startMedicine = () => startDrill('medicine');

async function startDrill(id) {
  drillId.value = id;
  activeHand.value = 'left';
  held.value = { left: null, right: null };
  inventory.value = [...activeDrill.value.inventory];
  section.value = 'zones';
  setTargetingCase(0);
  await nextTick();
  targetingTitle.value?.focus();
}

function selectZone(id) {
  if (!targetingCase.value) {
    zoneId.value = id;
  } else if (stage.value === 'scan' || stage.value === 'treat') {
    targetId.value = id;
    feedback.value = null;
  }
}

function swapInventory(index) {
  const hand = activeHand.value;
  const item = inventory.value[index];
  inventory.value[index] = held.value[hand];
  held.value[hand] = item;
}

function passTool(otherHand) {
  held.value[otherHand] = activeTool.value;
  held.value[activeHand.value] = null;
  activeHand.value = otherHand;
}

function report(text, success = false) {
  feedback.value = { text, success };
}

function useOnPatient() {
  const step = stage.value;
  if (step === 'scan' || step === 'rescan') {
    if (activeTool.value !== 'scanner') {
      report('Select the hand holding the HF2 health analyzer, or take it from inventory.');
      return;
    }
    stage.value = step === 'scan' ? 'treat' : 'complete';
    report(step === 'scan'
      ? 'Scan complete. Read the finding above, then equip the treatment tool.'
      : 'Rescan complete. Read the updated finding above.', true);
    return;
  }
  const { zone, tool, painRelief, feedback: targetingFeedback } = targetingCase.value;
  if (activeTool.value === 'scanner') {
    report('HF2 recheck complete. Review the finding and current medication, then equip the tool for the next step.', true);
    return;
  }
  if (painRelief && activeTool.value === painRelief) {
    if (painManaged.value) {
      report('The patient already has pain relief on board. Switch to the surgical tool.');
    } else {
      painManaged.value = true;
      report('Pain relief given. Equip the surgical tool and confirm the aim zone.', true);
    }
    return;
  }
  if (activeTool.value !== tool) {
    report(`Your active hand holds ${activeTool.value ? itemName(activeTool.value) : 'nothing'}. Equip ${itemName(tool)} for this step.`);
    return;
  }
  if (zone && targetId.value !== zone) {
    report(targetId.value
      ? `You selected ${zoneName(targetId.value)}. Match the exact body part and side, then try again.`
      : 'Select an aim zone that matches the HF2 finding first.');
    return;
  }
  if (painRelief && !painManaged.value) {
    report('The conscious patient flinched in pain and the operation failed. Manage pain before retrying.');
    return;
  }
  stage.value = 'rescan';
  report(`Correct. ${targetingFeedback} Switch back to the HF2 to rescan.`, true);
}

async function nextTargetingCase() {
  const next = caseIndex.value + 1;
  setTargetingCase(next < activeDrill.value.cases.length ? next : null);
  await nextTick();
  targetingTitle.value?.focus();
}

const surgicalAccess = {
  title: 'Open and close a surgical site', cue: 'Skin, vessel, and bone states',
  tools: ['scalpel', 'retractor', 'hemostat', 'line', 'cautery'],
  steps: [
    'A scalpel starts Incise Skin on an unopened zone. A retractor follows with Retract Skin. When the scan shows vessels unclamped, use the hemostat for Clamp Vessels.',
    'Some operations, including chest organ repair and Brain Repair, require open bone. Follow the scanner’s bone operations. A zone already broken can offer a different opening step.',
    'After the repair, close opened bone and mend any sawn bone shown on the scan. Use the offered skin closure operation and rescan.',
  ],
};

const examples = [
  {
    title: 'Left leg with two flags', cue: 'Left leg: BLEEDING and BROKEN',
    steps: [
      'Select Left leg and use gauze or a trauma kit for the external bleeding.',
      'Splint the left leg, then follow the FRACTURE guidance for Osteracil or use the bone repair route. Rescan for both flags.',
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
      'At 200% combined, keep treating. On the next scan, 150% BRUTE plus 45% BURN is 195%, below the cutoff.',
      'At 195% combined damage, the HF2 still shows critical blood. Control any ongoing bleeding, start a compatible transfusion, and check that blood is recovering.',
      'Rescan for blood level, the revive window, and any other blockers before using the defibrillator. Check blood again after the patient returns unconscious.',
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
      'Rescan the hand. Any injuries it had on the donor still need attention.',
    ],
  },
];
</script>

<style scoped>
.medical-training { display:grid; gap:var(--space-4); max-width:940px; margin-inline:auto; }
.medical-header { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:var(--space-3); }
.medical-training h1,.medical-training h2,.medical-training p { margin:0; }
.medical-training h1 { font-size:clamp(1.75rem,5vw,2.5rem); line-height:1.15; }
.medical-training h2 { font-size:1.25rem; line-height:1.3; }
.medical-training p,.medical-checklist span { color:var(--color-text-soft); }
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
.medical-target-name { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:var(--space-2); margin:0; padding:var(--space-2); background:var(--color-surface-control); border-radius:var(--radius-control); }
.medical-target-name dt { color:var(--color-text-soft); }
.medical-target-name dd { margin:0; color:var(--color-text-primary); font-weight:650; }
.medical-targeting-case .medical-target-feedback { color:#ffbc87; }
.medical-targeting-case .medical-target-correct { color:var(--color-positive-outline); }
.medical-target-actions { display:flex; flex-wrap:wrap; gap:var(--space-2); }
.medical-zone-picker { align-self:start; padding:var(--space-3); border:1px solid var(--color-border-subtle); border-radius:var(--radius-control); background:var(--color-surface-panel); }
.medical-zone-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:var(--space-2); margin-top:var(--space-4); }
.medical-zone-grid button { min-height:var(--height-toolbar); padding:var(--space-1); color:var(--color-text-primary); background:var(--color-surface-control); border:1px solid var(--color-border-control); border-radius:var(--radius-control); cursor:pointer; }
.medical-zone-grid .medical-zone-midline { border-color:var(--color-positive-selected); }
.medical-zone-grid button:focus-visible { outline:2px solid var(--color-positive-outline); }
.medical-zone-grid button[aria-pressed='true'] { color:var(--color-on-positive); background:var(--color-positive); border-color:var(--color-positive); font-weight:700; }
@media (max-width:680px) { .medical-zone-lesson { grid-template-columns:1fr; } }
@media (max-width:470px) { .medical-checklist { grid-template-columns:1fr; } }
</style>
