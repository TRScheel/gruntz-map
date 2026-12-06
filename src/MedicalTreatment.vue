<template>
  <details class="medical-treatment" :open="expanded || undefined">
    <summary>
      <span>{{ treatment.title }}</span>
      <small>{{ treatment.cue }}</small>
    </summary>
    <ol>
      <li v-for="step in treatment.steps" :key="step">{{ step }}</li>
    </ol>
    <slot />
    <ul v-if="treatment.tools?.length" class="medical-treatment-tools" aria-label="Related items">
      <li v-for="id in treatment.tools" :key="id">
        <a :href="`/item/${medicalTools[id].slug}`">{{ medicalTools[id].name }}</a>
      </li>
    </ul>
    <p v-if="treatment.source" class="medical-treatment-source">
      <a :href="treatment.source.url" target="_blank" rel="noopener">{{ treatment.source.label }}</a>
    </p>
  </details>
</template>

<script setup>
import { medicalTools } from './medical-training.js';

defineProps({ treatment: { type: Object, required: true }, expanded: Boolean });
</script>

<style scoped>
.medical-treatment { padding:var(--space-3) var(--space-4); border:1px solid var(--color-border-subtle); border-radius:var(--radius-control); background:var(--color-surface-card); }
.medical-treatment summary { cursor:pointer; font-weight:650; }
.medical-treatment summary::marker { color:var(--color-positive-outline); }
.medical-treatment summary small { display:block; margin-left:1.05em; color:var(--color-text-soft); font-size:.875rem; font-weight:400; }
.medical-treatment ol { margin:var(--space-3) 0 0; padding-inline-start:1.45em; }
.medical-treatment ol li + li { margin-top:var(--space-2); }
.medical-treatment-tools { display:flex; flex-wrap:wrap; list-style:none; padding:0; gap:var(--space-2); margin:var(--space-3) 0 0; }
.medical-treatment-tools a { display:block; padding:var(--space-1) var(--space-2); background:var(--color-surface-control); border-radius:var(--radius-control); }
.medical-treatment-source { margin:var(--space-2) 0 0; font-size:.875rem; }
</style>
