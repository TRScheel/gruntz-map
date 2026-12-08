<template>
  <section class="console-scanner" aria-labelledby="console-scanner-title">
    <header class="scanner-titlebar">
      <span>Health scan <span class="scanner-name">· {{ patientName }}</span></span>
      <button type="button" class="scanner-close" aria-label="Close HF2" title="Close HF2" @click="$emit('close')">
        <q-icon name="close" aria-hidden="true" />
      </button>
    </header>
    <div class="scanner-overview">
      <div class="scanner-identity">
        <q-icon class="scanner-emblem" name="monitor_heart" aria-hidden="true" />
        <div>
          <h3 id="console-scanner-title">HF2 Health Analyzer</h3>
          <p>Patient · {{ patientName }}</p>
        </div>
      </div>
      <p v-if="scenario.patientStatus" class="scanner-banner" :class="{ 'scanner-danger': scenario.patientStatus === 'Deceased' }">
        Patient status · {{ scenario.patientStatus }}
      </p>
      <div class="scanner-health">
        <span>Health</span>
        <span class="scanner-gauge" :style="{ '--fill': fill(health) }">
          <strong>{{ percentage(health) }}</strong>
        </span>
      </div>
      <dl class="scanner-damage">
        <div v-for="[kind, value] in damages" :key="kind" :class="severity(value)">
          <dt>{{ kind }}</dt>
          <dd>
            {{ percentage(value) }}
            <span class="scanner-minibar" :style="{ '--fill': fill(value) }" aria-hidden="true" />
          </dd>
        </div>
      </dl>
    </div>

    <div class="scanner-screen" tabindex="0" role="region" aria-label="Scan readout">
      <details v-for="panel in panels" :key="panel" class="scanner-section" open>
        <summary>{{ panel }}<span v-if="panel === 'Chemical Contents' && scenario.reagents" class="scanner-total"> · {{ reagentTotal }} U</span></summary>
        <template v-if="panel === 'Vitals'">
          <dl class="scanner-vitals">
            <div>
              <dt>Blood</dt>
              <dd v-if="scenario.blood">{{ scenario.blood[scanIndex] }}</dd>
              <dd v-else class="scanner-gauge" :style="{ '--fill': fill(vitals.bloodPercent) }">
                <strong>{{ vitals.bloodPercent }}% · {{ vitals.bloodVolume }} cL</strong>
              </dd>
            </div>
            <div><dt>Type</dt><dd>{{ vitals.bloodType }}</dd></div>
            <div><dt>Pulse</dt><dd :class="{ 'scanner-danger': vitals.pulse === 0 }">{{ vitals.pulse }} BPM</dd></div>
            <div><dt>Body temp</dt><dd>{{ vitals.temperature }}</dd></div>
          </dl>
          <p v-if="scenario.scanPanel === panel && stage !== 'complete'">{{ scenario.finding }}</p>
        </template>
        <template v-else-if="panel === 'Limbs' && limbs.length">
          <ul class="scanner-limbs">
            <li v-for="limb in limbs" :key="limb.zone" class="scanner-limb">
              <strong>{{ limb.zone }}</strong>
              <div class="scanner-limb-meters">
                <span v-for="[kind, value] in Object.entries({ Brute: limb.brute, Burn: limb.burn })" :key="kind"
                  class="scanner-limb-meter" :class="severity(value)" :aria-label="`${kind} ${percentage(value)}`">
                  <abbr :title="kind">{{ kind === 'Brute' ? 'BR' : 'BU' }}</abbr>
                  <span class="scanner-minibar" :style="{ '--fill': fill(value) }" aria-hidden="true" />
                  <span>{{ percentage(value) }}</span>
                </span>
              </div>
              <span class="scanner-flags">
                <span v-for="flag in limb.flags" :key="flag" class="scanner-flag"
                  :class="flag === 'Bandaged' ? 'scanner-flag-ok' : 'scanner-danger'">{{ flag }}</span>
                <span v-if="limb.fracture" class="scanner-fracture">
                  Fracture · {{ limb.fracture.additional.toFixed(2) }} U more · {{ formatSimulationTime(limb.fracture.seconds) }}
                </span>
              </span>
            </li>
          </ul>
        </template>
        <template v-else-if="panel === 'Surgery' && surgicalSites.length">
          <details v-for="site in surgicalSites" :key="site.zone" class="scanner-surgery" open>
            <summary>{{ site.zone }} <span class="scanner-flag">{{ site.state }}</span></summary>
            <div class="scanner-operations">
              <details v-for="{ id, label, tools } in operationOptions(site)" :key="id" class="scanner-operation">
                <summary>{{ label }}</summary>
                <ul v-if="tools.length" aria-label="Suitable tools from fastest to slowest">
                  <li v-for="tool in tools" :key="tool">{{ tool }}</li>
                </ul>
                <p v-else class="scanner-muted">No tool list available.</p>
              </details>
            </div>
          </details>
        </template>
        <template v-else-if="panel === 'Organs' && scenario.organFindings">
          <ul v-if="scenario.organFindings.length" class="scanner-reagents">
            <li v-for="organ in scenario.organFindings" :key="organ.name">
              <span>{{ organ.name }}</span><strong>{{ organ.damage }}</strong>
              <span v-if="organ.status" class="scanner-danger">{{ organ.status }}</span>
            </li>
          </ul>
          <p v-else class="scanner-muted">No organ damage.</p>
        </template>
        <template v-else-if="panel === 'Chemical Contents'">
          <ul v-if="scenario.reagents?.length" class="scanner-reagents">
            <li v-for="reagent in scenario.reagents" :key="reagent.name">
              <span class="scanner-swatch" :style="{ backgroundColor: reagent.color }" aria-hidden="true" />
              <strong>{{ reagent.units.toFixed(2) }} U</strong>
              <span>{{ reagent.name }} <span v-if="reagent.overdose" class="scanner-danger">· {{ reagent.overdose }}</span></span>
            </li>
          </ul>
          <p v-else-if="scenario.reagents" class="scanner-muted">No reagents detected.</p>
          <p v-else>{{ chemicals }}</p>
        </template>
        <template v-else-if="panel === 'Medical Advice'">
          <p :class="{ 'scanner-danger': scenario.patientStatus === 'Deceased' }">
            {{ scenario.medicalAdvice?.[scanIndex] || 'No additional advice.' }}
          </p>
        </template>
        <template v-else-if="panel === scenario.scanPanel">
          <div v-if="scenario.scanSubject" class="scanner-finding">
            <strong>{{ scenario.scanSubject }}</strong>
            <span v-if="flag" class="scanner-flag" :class="{ 'scanner-flag-ok': stage === 'complete' && !scenario.ongoingInjury }">{{ flag }}</span>
          </div>
          <p v-if="stage !== 'complete'">{{ scenario.finding }}</p>
        </template>
        <p v-else class="scanner-muted">No findings recorded.</p>
      </details>
      <details v-if="medicineLog" class="scanner-section scanner-medicine-log" open>
        <summary>Training medicine log</summary>
        <p v-if="!medicineLog.length">Give a pill or autoinjector dose to track its effect over time.</p>
        <ul v-else>
          <li v-for="medicine in medicineLog" :key="medicine.name">
            <strong>{{ medicine.name }}</strong>
            <span><template v-if="medicine.given">{{ medicine.given }} U given · </template>{{ medicine.blood.toFixed(2) }} U in blood</span>
            <span v-if="medicine.pending">{{ medicine.pending }} U awaiting absorption<span v-if="!simulationPaused && scenario.patientStatus !== 'Deceased'"> · {{ medicine.absorption }} s</span></span>
            <span v-if="medicine.clearsIn && scenario.patientStatus !== 'Deceased'">Estimated clearance in {{ medicine.clearsIn }} game seconds</span>
            <span v-else-if="medicine.blood && scenario.patientStatus === 'Deceased'">Metabolism stops while deceased</span>
            <span v-if="medicine.blood && medicine.rate && scenario.patientStatus !== 'Deceased'">Metabolism · {{ medicine.rate.toFixed(2) }} U per {{ medicine.cycleSeconds }} game seconds</span>
            <span v-if="medicine.lastSpent">Last cycle · {{ medicine.lastSpent.toFixed(2) }} U cleared<span v-if="medicine.lastHealed"> · {{ medicine.lastHealed }} healed</span></span>
            <span v-if="medicine.spent">Total cleared · {{ medicine.spent.toFixed(2) }} U<span v-if="medicine.healed"> · {{ medicine.healed }} healed</span></span>
          </li>
        </ul>
      </details>
    </div>
    <footer class="scanner-footer"><span>HF2 Field Analyzer</span><span>{{ status }}</span></footer>
    <details class="scanner-hint">
      <summary>Practice hint</summary>
      <p v-if="stage === 'complete'">{{ scenario.followUp }}</p>
      <p v-else>{{ scenario.task || 'Choose the medicine that matches the scan.' }}</p>
    </details>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { formatSimulationTime } from './medical-simulation.js';

const props = defineProps({
  scenario: { type: Object, required: true },
  patientName: { type: String, required: true },
  stage: String,
  painManaged: Boolean,
  status: String,
  surgeryOperations: { type: Object, required: true },
  medicineLog: Array,
  simulationPaused: Boolean,
});
defineEmits(['close']);

const damageTypes = ['Brute', 'Burn', 'Toxin', 'Oxygen'];
const scanIndex = computed(() => props.stage === 'complete' ? 1 : 0);
const surgicalSites = computed(() => props.scenario.surgeryFindings || (props.scenario.surgeryFinding ? [props.scenario.surgeryFinding] : []));
const panels = computed(() => [
  'Vitals', 'Limbs',
  ...(props.scenario.scanPanel === 'Surgery' || surgicalSites.value.length ? ['Surgery'] : []),
  'Organs', 'Chemical Contents', 'Medical Advice',
]);
const health = computed(() => props.scenario.health?.[scanIndex.value]);
const damages = computed(() => damageTypes.map((kind) => [kind, props.scenario[kind.toLowerCase()]?.[scanIndex.value]]));
const vitals = computed(() => ({
  bloodPercent: 100, bloodVolume: 560, bloodType: 'O+', pulse: 72, temperature: '37.0 °C (98.6 °F)',
  ...props.scenario.vitals,
}));
const limbs = computed(() => (props.scenario.limbFindings || []).map((limb) =>
  scanIndex.value && limb.treated ? { ...limb, ...limb.treated } : limb));
const flag = computed(() => props.stage === 'complete' ? props.scenario.followUpFlag : props.scenario.scanFlag);
const operationOptions = (site) => (site.operations || [])
  .filter((id) => id !== site.completedOperation || props.stage !== 'complete')
  .map((id) => ({ id, label: id.replace(/([a-z])([A-Z])/g, '$1 $2'), tools: [], ...props.surgeryOperations[id] }));
const reagentTotal = computed(() => (props.scenario.reagents || []).reduce((sum, reagent) => sum + reagent.units, 0).toFixed(2));
const chemicals = computed(() => {
  if (props.scenario.scanChemicals) return props.stage === 'complete' ? props.scenario.followUpChemicals : props.scenario.scanChemicals;
  if (props.scenario.painRelief) return props.painManaged ? 'Pain relief is on board.' : 'No pain medicine on board.';
  if (props.scenario.reagent) return props.stage === 'complete'
    ? `${props.scenario.reagent} administered in this drill.` : `No ${props.scenario.reagent} on board.`;
  return 'No chemical reading supplied for this case.';
});

const percentage = (value) => value == null ? '—' : `${value}%`;
const fill = (value) => `${Math.max(0, Math.min(100, value ?? 0))}%`;
const severity = (value) => value >= 100 ? 'scanner-danger' : value >= 40 ? 'scanner-warning' : !value ? 'scanner-muted' : '';
</script>

<style scoped>
.console-scanner {
  --scan-pad:clamp(9px,1.2vw,20px);
  --scan-subtle:#9dc5b8;
  --scan-bad:#ff8b89;
  --scan-warning:#f3ce76;
  font-size:.8rem;
}
.scanner-titlebar {
  display:flex; align-items:center; justify-content:space-between; gap:var(--space-2);
  min-width:0; padding:0 var(--scan-pad);
  background:#223e35; color:var(--console-accent); font-weight:750; text-transform:uppercase;
}
.scanner-name { color:var(--console-ink); }
.scanner-medicine-log > ul { display:grid; gap:8px; padding:0; list-style:none; }
.scanner-medicine-log li { display:grid; gap:2px; }
.scanner-close {
  display:grid; place-items:center; cursor:pointer; flex:none; width:32px; height:32px;
  border:0; border-radius:var(--radius-control); background:transparent; color:var(--console-accent);
}
.scanner-close:hover { background:#35574a; }
.scanner-overview { display:grid; gap:var(--space-2); padding:var(--scan-pad); }
.scanner-identity { display:flex; align-items:center; gap:clamp(8px,1.55vw,24px); padding-block:clamp(5px,1.3vh,14px); }
.scanner-emblem {
  display:grid; place-items:center; flex:none; width:clamp(30px,3.5vw,53px); aspect-ratio:1;
  border-radius:var(--radius-control); background:#24463c; color:var(--console-accent);
  font-size:clamp(17px,2vw,30px);
}
.scanner-identity h3 {
  margin:0; color:var(--console-ink); font-size:clamp(.9rem,1.5vw,1.45rem); line-height:1.15;
  font-weight:800; letter-spacing:.015em; text-transform:uppercase;
}
.scanner-identity p { margin:3px 0 0; color:var(--scan-subtle); font-size:.75rem; }
.scanner-banner {
  margin:0; padding:4px var(--space-2); border:1px solid currentColor; color:var(--scan-warning);
  text-align:center; font-weight:750; text-transform:uppercase;
}
.scanner-health,.scanner-vitals div {
  display:grid; align-items:center; grid-template-columns:minmax(6ch,19%) minmax(0,1fr); gap:var(--space-2);
}
.scanner-health > span:first-child,.scanner-vitals dt {
  color:var(--scan-subtle); text-transform:uppercase; font-size:.7rem;
}
.scanner-gauge {
  display:grid; place-items:center; min-height:18px; position:relative; isolation:isolate;
  border:1px solid var(--console-line); background:#182e29; color:var(--console-ink);
}
.scanner-gauge::before,.scanner-minibar::before { content:''; position:absolute; inset:0 auto 0 0; width:var(--fill); background:currentColor; }
.scanner-gauge::before { background:#416d5c; z-index:-1; }
.scanner-damage { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:var(--space-1); margin:0; }
.scanner-damage div {
  display:grid; align-content:start; gap:2px; min-width:0; padding:5px 6px;
  border:1px solid var(--console-line); background:#172e29;
}
.scanner-damage dt { color:var(--scan-subtle); font-size:.64rem; text-transform:uppercase; overflow-wrap:anywhere; }
.scanner-damage dd { margin:0; font-size:clamp(.85rem,1.4vw,1.35rem); line-height:1.15; font-weight:750; }
.scanner-damage .scanner-minibar { margin-top:3px; }
.scanner-minibar { position:relative; display:block; height:5px; min-width:0; background:#305044; }
.scanner-screen {
  display:grid; align-content:start; gap:var(--space-3); padding:0 var(--scan-pad) var(--scan-pad);
  min-height:0; overflow:auto; scrollbar-width:thin; scrollbar-color:#558e78 transparent;
}
.scanner-section > summary,.scanner-surgery > summary,.scanner-operation > summary,.scanner-hint > summary {
  list-style:none; display:flex; align-items:center; flex-wrap:wrap; gap:5px;
  cursor:pointer; padding:3px 0; color:var(--console-accent); text-transform:uppercase; font-weight:700;
}
.scanner-section > summary { border-bottom:1px solid var(--console-line); }
.scanner-hint { padding:2px var(--scan-pad); border-top:1px solid #806d43; background:#27261c; }
.scanner-hint > summary { color:var(--scan-warning); }
.scanner-hint p { margin:2px 0 var(--space-2); line-height:1.38; }
summary::-webkit-details-marker { display:none; }
summary::before {
  content:''; flex:none; width:0; height:0; margin-inline:2px;
  border:4px solid transparent; border-inline-start-color:currentColor; border-inline-end:0;
}
details[open] > summary::before { transform:rotate(90deg); }
.scanner-total { color:var(--scan-subtle); white-space:pre; }
.scanner-section p { margin:6px 0 0; line-height:1.38; }
.scanner-vitals { display:grid; gap:4px; margin:var(--space-2) 0 0; }
.scanner-vitals dd { margin:0; }
.scanner-limbs,.scanner-reagents,.scanner-surgery ul { list-style:none; margin:6px 0 0; padding:0; }
.scanner-limbs,.scanner-reagents { display:grid; gap:4px; }
.scanner-limb {
  display:grid; grid-template-columns:minmax(7ch,.85fr) minmax(11ch,1.5fr) minmax(0,1.5fr);
  align-items:start; gap:4px; padding-block:3px; border-bottom:1px solid #223c34;
}
.scanner-limb strong { line-height:1.2; }
.scanner-limb-meters { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:4px; }
.scanner-limb-meter {
  display:grid; grid-template-columns:auto minmax(0,1fr) 4ch; align-items:center; gap:2px; font-size:.65rem;
}
.scanner-flags { display:flex; flex-wrap:wrap; gap:3px; }
.scanner-fracture { flex-basis:100%; }
.scanner-limb-meter abbr { color:var(--scan-subtle); text-decoration:none; }
.scanner-finding { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-top:5px; }
.scanner-flag {
  border:1px solid currentColor; padding:0 4px; color:var(--scan-subtle);
  font-size:.65rem; line-height:1.4; text-transform:uppercase;
}
.scanner-flag-ok { color:var(--console-accent); }
.scanner-surgery { margin:var(--space-1) 0 0; }
.scanner-operations,.scanner-operation ul {
  margin-inline-start:6px; padding-inline-start:12px; border-inline-start:1px solid var(--console-line);
}
.scanner-operation li { padding-block:2px; }
.scanner-reagents li { display:grid; grid-template-columns:auto 7ch minmax(0,1fr); align-items:center; gap:7px; }
.scanner-swatch { width:8px; height:8px; border-radius:2px; }
.scanner-danger { color:var(--scan-bad); }
.scanner-warning { color:var(--scan-warning); }
.scanner-muted { color:var(--scan-subtle); }
.scanner-footer {
  display:flex; flex-wrap:wrap; justify-content:space-between; gap:4px; padding:4px var(--scan-pad);
  border-top:1px solid var(--console-line); color:var(--scan-subtle); font-size:.6875rem; text-transform:uppercase;
}
@media (max-width:1050px) {
  .scanner-limb { grid-template-columns:minmax(7ch,1fr) minmax(0,2fr); }
  .scanner-flags { grid-column:2; }
}
@media (orientation:landscape) and (max-height:520px) {
  .scanner-overview { gap:var(--space-1); padding-block:5px; }
  .scanner-identity { padding-block:2px; }
}
</style>
