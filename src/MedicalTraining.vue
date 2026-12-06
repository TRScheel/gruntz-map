<template>
  <main class="medical-training">
    <header class="medical-header">
      <div>
        <h1>Medical Training</h1>
        <p>Learn to read the HF2 and treat casualties in Gruntz.</p>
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
            <li><strong>Treat urgent findings</strong><span>Look for blood loss, oxygen damage, and any active revive timer.</span></li>
            <li><strong>Rescan</strong><span>Confirm which flags cleared and what still needs treatment.</span></li>
          </ol>
        </section>
        <section class="medical-findings" aria-label="Scanner findings and treatments">
          <MedicalTreatment v-for="id in triageTopics" :key="id" :treatment="treatments[id]" :expanded="id === 'scan'" />
        </section>
        <section class="medical-findings" aria-labelledby="examples-title">
          <h2 id="examples-title">Worked examples</h2>
          <MedicalTreatment v-for="example in examples" :key="example.title" :treatment="example" />
        </section>
      </q-tab-panel>

      <q-tab-panel name="zones" class="medical-lesson medical-zone-lesson">
        <section class="medical-zone-picker" aria-labelledby="zone-picker-title">
          <h2 id="zone-picker-title">Choose the affected zone</h2>
          <p>Left and right are the patient’s. Eyes has its own surgery zone.</p>
          <div class="medical-zone-grid" role="group" aria-label="Patient body zones">
            <button v-for="zone in orderedZones" :key="zone.id" type="button" :aria-pressed="zone.id === zoneId"
              :class="{ 'medical-zone-midline': zone.column === 2 }"
              :style="{ gridColumn: zone.column, gridRow: zone.row }" @click="zoneId = zone.id">
              {{ zone.label }}
            </button>
          </div>
        </section>
        <section class="medical-findings" aria-labelledby="zone-title">
          <h2 id="zone-title" aria-live="polite">{{ activeZone.label }}</h2>
          <MedicalTreatment v-for="(id, index) in activeZone.findings" :key="`${zoneId}-${id}`"
            :treatment="treatments[id]" :expanded="index === 0" />
        </section>
      </q-tab-panel>

      <q-tab-panel name="surgery" class="medical-lesson">
        <section aria-labelledby="surgery-title">
          <h2 id="surgery-title">Follow the operation on the scanner</h2>
          <ol class="medical-checklist">
            <li><strong>Position the patient</strong><span>Work with the patient lying down. Use a surgical surface when available.</span></li>
            <li><strong>Select the zone</strong><span>Expand the affected zone under Surgery on the HF2 and check its current state.</span></li>
            <li><strong>Use the listed tool</strong><span>The operation depends on the zone, the tool you hold, and the state of the skin, vessels, or bone.</span></li>
            <li><strong>Finish and rescan</strong><span>Close any opened bone before closing the skin. Confirm the operation and injury flags cleared.</span></li>
          </ol>
        </section>
        <section class="medical-findings" aria-label="Surgery procedures">
          <MedicalTreatment :treatment="surgicalAccess" expanded />
          <MedicalTreatment v-for="id in surgeryTopics" :key="id" :treatment="treatments[id]" />
        </section>
      </q-tab-panel>
    </q-tab-panels>
  </main>
</template>

<script setup>
import { computed, ref } from 'vue';
import MedicalTreatment from './MedicalTreatment.vue';
import { bodyZones, surgeryTopics, treatments, triageTopics } from './medical-training.js';

const section = ref('triage');
const zoneId = ref('chest');
const activeZone = computed(() => bodyZones.find(({ id }) => id === zoneId.value));
const orderedZones = [...bodyZones].sort((left, right) => left.row - right.row || left.column - right.column);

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
      'Check the timer and any blockers. CPR can buy time while damage is treated.',
      'Defibrillate when the scan permits it. Read the new scan and continue care after the patient returns unconscious.',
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
.medical-zone-lesson { grid-template-columns:minmax(290px,.9fr) minmax(0,1.4fr); }
.medical-zone-picker { align-self:start; padding:var(--space-3); border:1px solid var(--color-border-subtle); border-radius:var(--radius-control); background:var(--color-surface-panel); }
.medical-zone-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:var(--space-2); margin-top:var(--space-4); }
.medical-zone-grid button { min-height:var(--height-toolbar); padding:var(--space-1); color:var(--color-text-primary); background:var(--color-surface-control); border:1px solid var(--color-border-control); border-radius:var(--radius-control); cursor:pointer; }
.medical-zone-grid .medical-zone-midline { border-color:var(--color-positive-selected); }
.medical-zone-grid button:focus-visible { outline:2px solid var(--color-positive-outline); }
.medical-zone-grid button[aria-pressed='true'] { color:var(--color-on-positive); background:var(--color-positive); border-color:var(--color-positive); font-weight:700; }
@media (max-width:680px) { .medical-zone-lesson { grid-template-columns:1fr; } }
@media (max-width:470px) { .medical-checklist { grid-template-columns:1fr; } }
</style>
