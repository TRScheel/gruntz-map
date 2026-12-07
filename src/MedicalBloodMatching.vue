<template>
  <section class="medical-blood-matching" :aria-labelledby="headingId">
    <h3 :id="headingId">Blood type compatibility</h3>
    <p>Match the patient’s HF2 blood type to a donor pack in Gruntz.</p>
    <table :aria-labelledby="headingId">
      <colgroup><col /></colgroup>
      <colgroup><col v-for="donor in bloodTypes" :key="donor" /></colgroup>
      <thead>
        <tr><th rowspan="2" scope="col">Donor pack</th><th :colspan="bloodTypes.length" scope="colgroup">Patient blood type</th></tr>
        <tr><th v-for="patient in bloodTypes" :key="patient" scope="col">{{ patient }}</th></tr>
      </thead>
      <tbody>
        <tr v-for="{ donor, matches } in donorRows" :key="donor">
          <th scope="row">{{ donor }}</th>
          <td v-for="(compatible, index) in matches" :key="bloodTypes[index]" :class="{ 'blood-match': compatible }">
            <span class="match-status">{{ compatible ? 'Compatible' : 'Incompatible' }}</span>
            <span aria-hidden="true">{{ compatible ? '✓' : '×' }}</span>
          </td>
        </tr>
      </tbody>
    </table>
    <p class="medical-blood-legend"><span><b class="blood-match">✓</b> Compatible</span><span><b>×</b> Incompatible</span></p>
    <p class="medical-blood-note">Gruntz uses the same basic ABO and Rh rules as real-world red cell transfusions. Plasma follows different rules, and blood banks crossmatch red cells. <a href="https://professionaleducation.blood.ca/en/transfusion/publications/blood-basics">Canadian Blood Services</a></p>
    <template v-if="practice">
      <h4>Practice · The HF2 shows A−</h4>
      <p>Which bag can this patient receive?</p>
      <div class="medical-blood-choices" role="group" aria-label="Choose a blood bag for an A− patient">
        <q-btn v-for="donor in practiceBags" :key="donor" outline no-caps :label="donor"
          :aria-pressed="selected === donor" :color="selected === donor ? feedbackColor : undefined" @click="selected = donor" />
      </div>
      <p v-if="selected" class="medical-blood-feedback" :class="`text-${feedbackColor}`" role="status">
        <template v-if="compatible">Correct. A− patients can receive A− or O− blood.</template>
        <template v-else-if="selected.endsWith('+')">An A− patient needs Rh-negative blood. Try A− or O−.</template>
        <template v-else>B− is an incompatible blood group for this patient. Try A− or O−.</template>
      </p>
    </template>
  </section>
</template>

<script setup>
import { computed, ref, useId } from 'vue';
import { bloodCompatibility } from './medical-training.js';

defineProps({ practice: Boolean });
const headingId = useId();
const bloodTypes = Object.keys(bloodCompatibility);
const donorRows = bloodTypes.map((donor) => ({
  donor, matches: bloodTypes.map((patient) => bloodCompatibility[patient].includes(donor)),
}));
const selected = ref('');
const practiceBags = ['A−', 'O+', 'B−', 'O−'];
const compatible = computed(() => bloodCompatibility['A−'].includes(selected.value));
const feedbackColor = computed(() => compatible.value ? 'positive' : 'negative');
</script>

<style scoped>
.medical-blood-matching { display:grid; gap:var(--space-2); padding:var(--space-3); border:1px solid var(--color-border-subtle); border-radius:var(--radius-control); background:var(--color-surface-card); }
.medical-blood-matching :is(h3,h4,p) { margin:0; }
.medical-blood-matching h3 { font-size:1rem; line-height:1.3; }
.medical-blood-matching h4 { margin-top:var(--space-2); font-size:.95rem; line-height:1.3; }
.medical-blood-matching p { color:var(--color-text-soft); }
.medical-blood-matching table { width:100%; max-width:440px; border-collapse:collapse; font-size:.8125rem; line-height:1.25; }
.medical-blood-matching th,.medical-blood-matching td { padding:2px; border:1px solid var(--color-border-control); text-align:center; white-space:nowrap; }
.medical-blood-matching th { background:var(--color-surface-control); }
.medical-blood-matching td { color:var(--color-text-muted); }
.medical-blood-matching td.blood-match { background:#23452e; color:var(--color-positive-outline); font-weight:750; }
.match-status { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }
.medical-blood-legend { display:flex; flex-wrap:wrap; gap:var(--space-1) var(--space-3); }
.medical-blood-legend b { color:var(--color-text-muted); }
.medical-blood-legend .blood-match { color:var(--color-positive-outline); }
.medical-blood-note { font-size:.8125rem; }
.medical-blood-note a { color:var(--color-positive-outline); }
.medical-blood-choices { display:flex; flex-wrap:wrap; gap:var(--space-2); }
.medical-blood-matching .medical-blood-feedback { font-weight:600; }
</style>
