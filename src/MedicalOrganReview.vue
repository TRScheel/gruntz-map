<template>
  <section class="medical-organ-review" aria-labelledby="organ-review-title">
    <h2 id="organ-review-title">Check organ damage</h2>
    <p>Open Organ Damage on the HF2 even when you have already found a limb injury. Note which organs are bruised or broken, then compare with vitals and Chemical Contents.</p>
    <dl class="medical-organ-checks">
      <div v-for="entry in organChecks" :key="entry.organ">
        <dt>{{ entry.organ }}</dt><dd>{{ entry.check }}</dd>
      </div>
    </dl>

    <section class="medical-organ-case" aria-labelledby="liver-case-title">
      <h3 id="liver-case-title">Scan exercise · Bruised liver</h3>
      <dl class="medical-organ-scan">
        <div><dt>Organ Damage</dt><dd>Liver · BRUISED</dd></div>
        <div><dt>Chemical Contents</dt><dd>Oxycodone · <strong>OD</strong></dd></div>
      </dl>
      <p>What should you do about the flagged medicine?</p>
      <div class="medical-organ-answers" role="group" aria-label="Overdose response">
        <q-btn v-for="answer in answers" :key="answer.id" outline no-caps :label="answer.label"
          :aria-pressed="selected === answer" :color="selected === answer ? 'positive' : undefined" @click="selected = answer" />
      </div>
      <p v-if="selected" class="medical-organ-feedback" role="status">{{ selected.feedback }}</p>
    </section>
  </section>
</template>

<script setup>
import { shallowRef } from 'vue';
import { organChecks } from './medical-training.js';

const selected = shallowRef(null);
const answers = [
  { id: 'repeat', label: 'Give more Oxycodone', feedback: 'Chemical Contents flags Oxycodone as an overdose. Hold more of that medicine and monitor the live HF2.' },
  { id: 'hold', label: 'Hold Oxycodone and monitor the live HF2', feedback: 'Correct. Check blood before dialysis, which clears excess Oxycodone at the cost of blood. Use Dylovene for toxin damage. Follow the OD flag and liver row separately.' },
  { id: 'ignore', label: 'Track only the liver', feedback: 'Read both rows. The bruised liver is an organ finding, and the OD flag tells you which medicine to hold.' },
];
</script>

<style scoped>
.medical-organ-review,.medical-organ-case { display:grid; gap:var(--space-2); padding:var(--space-3); border:1px solid var(--color-border-subtle); border-radius:var(--radius-control); }
.medical-organ-review { background:var(--color-surface-card); }
.medical-organ-case { background:var(--color-surface-control); }
.medical-organ-review h2,.medical-organ-review h3,.medical-organ-review p,.medical-organ-review dl,.medical-organ-review dd { margin:0; }
.medical-organ-review h2 { font-size:1.25rem; line-height:1.3; }
.medical-organ-review h3 { font-size:1rem; line-height:1.3; }
.medical-organ-review p,.medical-organ-checks dd,.medical-organ-scan dt { color:var(--color-text-soft); }
.medical-organ-checks { display:grid; gap:var(--space-1); }
.medical-organ-checks > div { display:grid; grid-template-columns:minmax(7rem,1fr) minmax(0,5fr); gap:var(--space-2); padding-block:var(--space-1); border-bottom:1px solid var(--color-border-divider); }
.medical-organ-checks dt { font-weight:650; }
.medical-organ-scan { display:flex; flex-wrap:wrap; column-gap:var(--space-4); row-gap:var(--space-2); }
.medical-organ-scan strong { color:#ffbc87; }
.medical-organ-answers { display:flex; flex-wrap:wrap; gap:var(--space-2); }
.medical-organ-review .medical-organ-feedback { color:var(--color-positive-outline); }
@media (max-width:470px) { .medical-organ-checks > div { grid-template-columns:1fr; gap:0; } }
</style>
