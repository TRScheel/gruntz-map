<template>
  <section class="medical-blood-matching" aria-labelledby="blood-matching-title">
    <h3 id="blood-matching-title">Match the blood bag to the patient</h3>
    <p>Read the patient’s blood type on the HF2, then check the bag’s type. Use this chart for human blood packs in Gruntz. O− can be given to any listed type, and an AB+ patient can receive any listed bag.</p>
    <table aria-labelledby="blood-matching-title">
      <thead><tr><th scope="col">Patient type</th><th scope="col">Compatible blood bags</th></tr></thead>
      <tbody>
        <tr v-for="(donors, patient) in bloodCompatibility" :key="patient">
          <th scope="row">{{ patient }}</th><td>{{ donors.join(', ') }}</td>
        </tr>
      </tbody>
    </table>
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
  </section>
</template>

<script setup>
import { computed, ref } from 'vue';
import { bloodCompatibility } from './medical-training.js';

const selected = ref('');
const practiceBags = ['A−', 'O+', 'B−', 'O−'];
const compatible = computed(() => bloodCompatibility['A−'].includes(selected.value));
const feedbackColor = computed(() => compatible.value ? 'positive' : 'negative');
</script>

<style scoped>
.medical-blood-matching { display:grid; gap:var(--space-2); margin-top:var(--space-3); padding:var(--space-3); border-radius:var(--radius-control); background:var(--color-surface-control); }
.medical-blood-matching :is(h3,h4,p) { margin:0; }
.medical-blood-matching h3 { font-size:1rem; line-height:1.3; }
.medical-blood-matching h4 { margin-top:var(--space-2); font-size:.95rem; line-height:1.3; }
.medical-blood-matching p { color:var(--color-text-soft); }
.medical-blood-matching table { width:100%; border-collapse:collapse; }
.medical-blood-matching th,.medical-blood-matching td { padding:var(--space-1) var(--space-2); border-bottom:1px solid var(--color-border-control); text-align:left; }
.medical-blood-matching th { white-space:nowrap; }
.medical-blood-matching th[scope='row'] { color:var(--color-positive-outline); }
.medical-blood-choices { display:flex; flex-wrap:wrap; gap:var(--space-2); }
.medical-blood-matching .medical-blood-feedback { font-weight:600; }
@media (max-width:400px) { .medical-blood-matching th { white-space:normal; } }
</style>
